use serde_json::{json, Value};
use std::{fs, io::Write, path::PathBuf, sync::Mutex};
use tauri_plugin_dialog::DialogExt;

#[derive(Default)]
pub struct Directory(Mutex<std::collections::HashSet<PathBuf>>);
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
    dir.0.lock().unwrap().insert(path);
    Ok(Some(data))
}

#[tauri::command]
pub async fn save(
    path: PathBuf,
    project: Value,
    dir: tauri::State<'_, Directory>,
) -> Result<(), String> {
    if !dir.0.lock().unwrap().contains(&path) {
        return Err("Select the project first".into());
    }
    let target = path.join(FILE);
    if target.is_symlink() {
        return Err("Refusing symbolic link".into());
    }
    let mut file = tempfile::NamedTempFile::new_in(&path).map_err(|e| e.to_string())?;
    serde_json::to_writer_pretty(&mut file, &project).map_err(|e| e.to_string())?;
    file.flush()
        .and_then(|_| file.as_file().sync_all())
        .map_err(|e| e.to_string())?;
    file.persist(path.join(FILE)).map_err(|e| e.to_string())?;
    Ok(())
}

fn session_file(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    use tauri::Manager;
    let folder = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    Ok(folder.join("session-v1.json"))
}

#[tauri::command]
pub async fn save_session(
    app: tauri::AppHandle,
    dir: tauri::State<'_, Directory>,
    data: Value,
) -> Result<(), String> {
    let path = data["path"].as_str().ok_or("Missing project path")?;
    if !path.is_empty() && !dir.0.lock().unwrap().contains(&PathBuf::from(path)) {
        return Err("Select the project first".into());
    }
    let target = session_file(&app)?;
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
    app: tauri::AppHandle,
    dir: tauri::State<'_, Directory>,
) -> Result<Value, String> {
    let file = session_file(&app)?;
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
            dir.0.lock().unwrap().insert(root);
        } else {
            data["path"] = json!("");
            data["detached"] = json!(true);
        }
    }
    Ok(data)
}
