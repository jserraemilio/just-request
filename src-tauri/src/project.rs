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
