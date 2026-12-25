// Windows taskbar Jump List. Links carry only an opaque recovery ID, never a path.
use windows::{
    core::{w, Interface, Result, HSTRING},
    Win32::{
        Storage::EnhancedStorage::PKEY_Title,
        System::Com::{
            CoCreateInstance, CoInitializeEx, CoUninitialize, StructuredStorage::PROPVARIANT,
            CLSCTX_INPROC_SERVER, COINIT_APARTMENTTHREADED,
        },
        UI::Shell::{
            Common::{IObjectArray, IObjectCollection},
            DestinationList, EnumerableObjectCollection, ICustomDestinationList, IShellLinkW,
            PropertiesSystem::IPropertyStore,
            SetCurrentProcessExplicitAppUserModelID, ShellLink,
        },
    },
};

pub fn init() {
    unsafe {
        let _ = SetCurrentProcessExplicitAppUserModelID(w!("dev.justrequest.desktop"));
    }
}

unsafe fn add(items: &IObjectCollection, exe: &HSTRING, title: &str, args: &str) -> Result<()> {
    let link: IShellLinkW = CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER)?;
    link.SetPath(exe)?;
    link.SetArguments(&HSTRING::from(args))?;
    link.SetIconLocation(exe, 0)?;
    let store: IPropertyStore = link.cast()?;
    store.SetValue(&PKEY_Title, &PROPVARIANT::from(title))?;
    store.Commit()?;
    items.AddObject(&link)
}

unsafe fn publish(exe: &HSTRING, entries: &[(String, String)]) -> Result<()> {
    let list: ICustomDestinationList =
        CoCreateInstance(&DestinationList, None, CLSCTX_INPROC_SERVER)?;
    list.SetAppID(w!("dev.justrequest.desktop"))?;
    let mut limit = 0;
    let removed: IObjectArray = list.BeginList(&mut limit)?;
    let tasks: IObjectCollection =
        CoCreateInstance(&EnumerableObjectCollection, None, CLSCTX_INPROC_SERVER)?;
    add(&tasks, exe, "New Window", "--new-window")?;
    list.AddUserTasks(&tasks)?;
    let recent: IObjectCollection =
        CoCreateInstance(&EnumerableObjectCollection, None, CLSCTX_INPROC_SERVER)?;
    let mut hidden = Vec::new();
    for index in 0..removed.GetCount()? {
        if let Ok(link) = removed.GetAt::<IShellLinkW>(index) {
            let mut args = [0u16; 128];
            if link.GetArguments(&mut args).is_ok() {
                hidden.push(
                    String::from_utf16_lossy(&args)
                        .trim_end_matches('\0')
                        .to_owned(),
                );
            }
        }
    }
    for (slot, title) in entries.iter().take(limit.min(5) as usize) {
        let args = format!("--project={slot}");
        if super::project::valid_slot(slot) && !hidden.contains(&args) {
            add(&recent, exe, title, &args)?;
        }
    }
    if recent.GetCount()? > 0 {
        // Windows privacy settings may forbid destinations while still allowing tasks.
        let _ = list.AppendCategory(w!("Recent projects"), &recent);
    }
    list.CommitList()
}

pub fn update(entries: Vec<(String, String)>) -> Result<()> {
    static LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());
    let _guard = LOCK.lock().unwrap();
    let exe = std::env::current_exe()?;
    unsafe {
        CoInitializeEx(None, COINIT_APARTMENTTHREADED).ok()?;
        let result = publish(&HSTRING::from(exe.as_os_str()), &entries);
        CoUninitialize();
        result
    }
}
