use serde_json::{json, Value};
use std::{fs, io::Write, path::PathBuf, sync::Mutex};
use tauri::Manager;
use tauri_plugin_dialog::DialogExt;

#[derive(Default)]
pub struct Directory {
    paths: Mutex<std::collections::HashSet<PathBuf>>,
    windows: Mutex<std::collections::HashMap<String, String>>,
}
const FILE: &str = "just-request.json";
#[tauri::command]
pub async fn choose(
    app: tauri::AppHandle,
    dir: tauri::State<'_, Directory>,
) -> Result<Option<Value>, String> {
    let Some(folder) = app.dialog().file().blocking_pick_folder() else {
        return Ok(None);
    };
    let path = folder.into_path().map_err(|e| e.to_string())?;
    let file = path.join(FILE);
    if file.is_symlink() {
        return Err("Refusing symbolic link".into());
    }
    let (project, exists) = match fs::read(&file) {
        Ok(data) => (
            serde_json::from_slice::<Value>(&data).map_err(|e| e.to_string())?,
            true,
        ),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => (Value::Null, false),
        Err(e) => return Err(e.to_string()),
    };
    let data = json!({"path":path,"project":project,"exists":exists});
    dir.paths.lock().unwrap().insert(path);
    Ok(Some(data))
}

#[tauri::command]
pub async fn save(
    path: PathBuf,
    project: Value,
    expected: Option<Value>,
    dir: tauri::State<'_, Directory>,
) -> Result<(), String> {
    if !dir.paths.lock().unwrap().contains(&path) {
        return Err("Select the project first".into());
    }
    let target = path.join(FILE);
    if target.is_symlink() {
        return Err("Refusing symbolic link".into());
    }
    if let Some(expected) = expected {
        let bytes = fs::read(&target).map_err(|e| e.to_string())?;
        let disk: Value = serde_json::from_slice(&bytes).map_err(|e| e.to_string())?;
        if disk != expected {
            return Err("Project changed outside Just Request".into());
        }
    }
    let mut file = tempfile::NamedTempFile::new_in(&path).map_err(|e| e.to_string())?;
    serde_json::to_writer_pretty(&mut file, &project).map_err(|e| e.to_string())?;
    file.flush()
        .and_then(|_| file.as_file().sync_all())
        .map_err(|e| e.to_string())?;
    file.persist(path.join(FILE)).map_err(|e| e.to_string())?;
    Ok(())
}

fn session_file(app: &tauri::AppHandle, slot: Option<&str>) -> Result<PathBuf, String> {
    let folder = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    match slot {
        Some(id) if valid_slot(id) => Ok(folder.join(format!("project-{id}.json"))),
        Some(_) => Err("Invalid project session".into()),
        None => Ok(folder.join("session-v1.json")),
    }
}

#[tauri::command]
pub async fn save_session(
    app: tauri::AppHandle,
    dir: tauri::State<'_, Directory>,
    window: tauri::Window,
    staging: Option<bool>,
    data: Value,
) -> Result<(), String> {
    let path = data["path"].as_str().ok_or("Missing project path")?;
    if !path.is_empty() && !dir.paths.lock().unwrap().contains(&PathBuf::from(path)) {
        return Err("Select the project first".into());
    }
    let slot = data["slot"].as_str().ok_or("Missing session ID")?;
    let target = session_file(&app, Some(slot))?;
    if staging != Some(true) {
        dir.windows
            .lock()
            .unwrap()
            .insert(window.label().to_string(), slot.to_string());
    }
    let mut file =
        tempfile::NamedTempFile::new_in(target.parent().unwrap()).map_err(|e| e.to_string())?;
    let bytes = serde_json::to_vec(&data).map_err(|e| e.to_string())?;
    file.write_all(&bytes)
        .and_then(|_| file.as_file().sync_all())
        .map_err(|e| e.to_string())?;
    file.persist(target).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub async fn restore_session(
    slot: Option<String>,
    app: tauri::AppHandle,
    dir: tauri::State<'_, Directory>,
) -> Result<Value, String> {
    let file = session_file(&app, slot.as_deref())?;
    if file.is_symlink() {
        return Err("Refusing symbolic link".into());
    }
    let bytes = match fs::read(file) {
        Ok(data) => data,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(Value::Null),
        Err(e) => return Err(e.to_string()),
    };
    let mut data: Value = serde_json::from_slice(&bytes).map_err(|e| e.to_string())?;
    if let Some(path) = data["path"].as_str().filter(|s| !s.is_empty()) {
        let root = PathBuf::from(path);
        let target = root.join(FILE);
        // Never silently replace a project changed outside the app.
        let disk = if target.is_symlink() {
            None
        } else {
            fs::read(&target)
                .ok()
                .and_then(|bytes| serde_json::from_slice::<Value>(&bytes).ok())
        };
        if !target.is_symlink() && disk.as_ref() == Some(&data["saved"]) {
            dir.paths.lock().unwrap().insert(root);
        } else {
            data["path"] = json!("");
            data["detached"] = json!(true);
        }
    }
    Ok(data)
}

pub fn valid_slot(slot: &str) -> bool {
    slot.len() == 36 && slot.bytes().all(|b| b.is_ascii_hexdigit() || b == b'-')
}

#[tauri::command]
pub async fn focus_project(
    app: tauri::AppHandle,
    dir: tauri::State<'_, Directory>,
    slot: String,
) -> Result<bool, String> {
    let windows = app.webview_windows();
    let mut sessions = dir.windows.lock().unwrap();
    sessions.retain(|label, _| windows.contains_key(label));
    if let Some(window) = sessions.iter().find_map(|(label, id)| {
        if id == &slot {
            windows.get(label)
        } else {
            None
        }
    }) {
        window.unminimize().map_err(|e| e.to_string())?;
        window.set_focus().map_err(|e| e.to_string())?;
        return Ok(true);
    }
    Ok(false)
}

#[tauri::command]
pub async fn open_project_window(
    app: tauri::AppHandle,
    dir: tauri::State<'_, Directory>,
    slot: String,
) -> Result<(), String> {
    if slot != "blank" && !valid_slot(&slot) {
        return Err("Invalid project session".into());
    }
    if slot != "blank" && focus_project(app.clone(), dir.clone(), slot.clone()).await? {
        return Ok(());
    }
    static NEXT: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(0);
    let mut config = app.config().app.windows[0].clone();
    config.label = format!(
        "project-{}-{}",
        slot,
        NEXT.fetch_add(1, std::sync::atomic::Ordering::Relaxed)
    );
    tauri::WebviewWindowBuilder::from_config(&app, &config)
        .and_then(|builder| builder.build())
        .map_err(|e| e.to_string())?;
    dir.windows.lock().unwrap().insert(config.label, slot);
    Ok(())
}

#[tauri::command]
pub async fn update_tasks(entries: Vec<(String, String)>) -> Result<(), String> {
    #[cfg(windows)]
    return std::thread::spawn(move || crate::jump::update(entries))
        .join()
        .map_err(|_| "Jump List worker failed")?
        .map_err(|e| e.to_string());
    #[cfg(not(windows))]
    {
        let _ = entries;
        Ok(())
    }
}

#[cfg(windows)]
pub fn launch(args: impl Iterator<Item = String>) -> Option<String> {
    args.skip(1).find_map(|arg| {
        if arg == "--new-window" {
            Some("blank".into())
        } else {
            arg.strip_prefix("--project=")
                .filter(|id| valid_slot(id))
                .map(String::from)
        }
    })
}
