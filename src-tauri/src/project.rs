use serde_json::{json, Value};
use std::{fs, path::PathBuf, sync::Mutex};
use tauri::Manager;
use tauri_plugin_dialog::DialogExt;

#[derive(Default)]
pub struct Directory {
    vault: Mutex<Option<vault::Vault>>,
    paths: Mutex<std::collections::HashSet<PathBuf>>,
    windows: Mutex<std::collections::HashMap<String, String>>,
}
impl Directory {
    fn with_vault<T>(
        &self,
        app: &tauri::AppHandle,
        op: impl FnOnce(&vault::Vault) -> Result<T, String>,
    ) -> Result<T, String> {
        let mut state = self
            .vault
            .lock()
            .map_err(|_| "Credential store unavailable")?;
        let root = app
            .path()
            .app_local_data_dir()
            .map_err(|e| e.to_string())?
            .join("vault");
        op(state.get_or_insert_with(|| vault::Vault::new(root)))
    }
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
            dir.with_vault(&app, |v| v.load_project(&file, &data))?,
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
    app: tauri::AppHandle,
    path: PathBuf,
    project: Value,
    expected: Option<Value>,
    dir: tauri::State<'_, Directory>,
) -> Result<(), String> {
    if !dir.paths.lock().unwrap().contains(&path) {
        return Err("Select the project first".into());
    }
    dir.with_vault(&app, |v| {
        v.save_project(&path.join(FILE), project, expected.as_ref())
    })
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
    dir.with_vault(&app, |v| v.save_session(&target, &data))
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
    let bytes = match fs::read(&file) {
        Ok(data) => data,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(Value::Null),
        Err(e) => return Err(e.to_string()),
    };
    let mut data = dir.with_vault(&app, |v| v.read_session(&file, &bytes))?;
    if let Some(path) = data["path"].as_str().filter(|s| !s.is_empty()) {
        let root = PathBuf::from(path);
        let target = root.join(FILE);
        // Never silently replace a project changed outside the app.
        let disk = if target.is_symlink() {
            None
        } else {
            fs::read(&target).ok().and_then(|bytes| {
                dir.with_vault(&app, |v| v.load_project(&target, &bytes))
                    .ok()
            })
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

#[tauri::command]
pub async fn export_archive(
    app: tauri::AppHandle,
    request: tauri::ipc::Request<'_>,
) -> Result<bool, String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("Missing archive".into());
    };
    let Some(target) = app
        .dialog()
        .file()
        .add_filter("Just Request", &["jrexport"])
        .set_file_name("Just Request.jrexport")
        .blocking_save_file()
    else {
        return Ok(false);
    };
    let mut path = target.into_path().map_err(|e| e.to_string())?;
    if path.extension().is_none() {
        path.set_extension("jrexport");
    }
    if path.extension().and_then(|v| v.to_str()) != Some("jrexport") || path.is_symlink() {
        return Err("Choose a .jrexport file".into());
    }
    vault::write_archive(&path, bytes)?;
    Ok(true)
}

// Never use a directory or session ID supplied by the archive. Create new
// folders even when a project with an identical name already exists.
#[tauri::command]
pub async fn import_archive(
    app: tauri::AppHandle,
    dir: tauri::State<'_, Directory>,
    mut sessions: Vec<Value>,
) -> Result<Option<Vec<Value>>, String> {
    let Some(parent) = app
        .dialog()
        .file()
        .set_title("Choose a destination for new project folders")
        .blocking_pick_folder()
    else {
        return Ok(None);
    };
    let root = parent.into_path().map_err(|e| e.to_string())?;
    dir.with_vault(&app, |v| {
        let mut results = Vec::new();
        let mut files = Vec::new();
        let mut folders = Vec::new();
        for data in &mut sessions {
            let mut import = || -> Result<(), String> {
                let slot = uuid::Uuid::new_v4().to_string();
                let file = session_file(&app, Some(&slot))?;
                let name: String = data["project"]["name"]
                    .as_str()
                    .ok_or("Invalid project")?
                    .chars()
                    .take(64)
                    .map(|c| {
                        if c.is_alphanumeric() || c == '-' || c == '_' || c == ' ' {
                            c
                        } else {
                            '_'
                        }
                    })
                    .collect();
                let path = root.join(format!("{} - {}", name.trim(), &slot[..8]));
                fs::create_dir(&path).map_err(|e| e.to_string())?;
                folders.push(path.clone());
                let project = if data["saved"].is_null() {
                    let mut empty = data["project"].clone();
                    empty["requests"] = json!([]);
                    empty
                } else {
                    data["saved"].clone()
                };
                data["saved"] = project;
                data["path"] = json!(path);
                data["slot"] = json!(slot);
                v.save_session(&file, data)?;
                files.push(file);
                v.save_project(&path.join(FILE), data["saved"].clone(), None)?;
                results.push(json!({"slot":slot,"path":path}));
                Ok(())
            };
            if let Err(err) = import() {
                for file in files {
                    let _ = fs::remove_file(file);
                }
                for folder in folders {
                    let _ = fs::remove_file(folder.join(FILE));
                    let _ = fs::remove_dir(folder);
                }
                return Err(err);
            }
        }
        dir.paths.lock().unwrap().extend(folders);
        Ok(Some(results))
    })
}
