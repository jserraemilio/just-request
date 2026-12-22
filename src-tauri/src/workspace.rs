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
    let items = match fs::read(&file) {
        Ok(data) => serde_json::from_slice::<Vec<Value>>(&data).map_err(|e| e.to_string())?,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => vec![],
        Err(e) => return Err(e.to_string()),
    };
    let data = json!({"path":path,"items":items});
    dir.0.lock().unwrap().insert(path);
    Ok(Some(data))
}

#[tauri::command]
pub async fn save(
    path: PathBuf,
    items: Vec<Value>,
    dir: tauri::State<'_, Directory>,
) -> Result<(), String> {
    if !dir.0.lock().unwrap().contains(&path) {
        return Err("Select the workspace first".into());
    }
    let mut file = tempfile::NamedTempFile::new_in(&path).map_err(|e| e.to_string())?;
    serde_json::to_writer_pretty(&mut file, &items).map_err(|e| e.to_string())?;
    file.flush()
        .and_then(|_| file.as_file().sync_all())
        .map_err(|e| e.to_string())?;
    file.persist(path.join(FILE)).map_err(|e| e.to_string())?;
    Ok(())
}
