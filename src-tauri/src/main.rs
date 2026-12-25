#![windows_subsystem = "windows"]
mod http;
mod project;
fn main() {
    let context = tauri::generate_context!();
    #[cfg(windows)]
    let context = {
        let mut context = context;
        context.config_mut().app.windows[0].decorations = false;
        context
    };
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
            project::focus_project,
            project::open_project_window,
            project::save,
            project::save_session,
            project::restore_session
        ])
        .run(context)
        .expect("Just Request");
}
