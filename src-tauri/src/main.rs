#![windows_subsystem = "windows"]
mod http;
mod workspace;
fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(workspace::Directory::default())
        .manage(
            transport::Client::builder()
                .user_agent("JustRequest/0.1")
                .redirect(transport::redirect::Policy::none())
                .timeout(std::time::Duration::from_secs(60))
                .build()
                .expect("HTTP client"),
        )
        .invoke_handler(tauri::generate_handler![
            http::send,
            workspace::choose,
            workspace::save
        ])
        .run(tauri::generate_context!())
        .expect("Just Request");
}
