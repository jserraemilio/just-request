#![windows_subsystem = "windows"]
mod http;
mod project;
fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(project::Directory::default())
        .manage(transport::Pending::default())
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
            http::cancel,
            project::choose,
            project::save,
            project::save_session,
            project::restore_session
        ])
        .run(tauri::generate_context!())
        .expect("Just Request");
}
