#![windows_subsystem = "windows"]
mod http;
#[cfg(windows)]
mod jump;
mod project;
fn main() {
    // Set WebView2's clear color before the first controller is created.
    #[cfg(windows)]
    std::env::set_var("WEBVIEW2_DEFAULT_BACKGROUND_COLOR", "FF17181D");
    let context = tauri::generate_context!();
    #[cfg(windows)]
    let context = {
        jump::init();
        let mut context = context;
        if let Some(slot) = project::launch(std::env::args()) {
            context.config_mut().app.windows[0].label = format!("project-{slot}-startup");
        }
        let window = &mut context.config_mut().app.windows[0];
        window.decorations = false;
        window.visible = false;
        context
    };
    let builder = tauri::Builder::default();
    #[cfg(windows)]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, args, _| {
        use tauri::Manager;
        let handle = app.clone();
        let slot = project::launch(args.into_iter()).unwrap_or_else(|| "blank".into());
        tauri::async_runtime::spawn(async move {
            let _ = project::open_project_window(handle.clone(), handle.state(), slot).await;
        });
    }));
    builder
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
            project::export_archive,
            project::import_archive,
            project::update_tasks,
            project::focus_project,
            project::open_project_window,
            project::save,
            project::save_session,
            project::restore_session
        ])
        .run(context)
        .expect("Just Request");
}
