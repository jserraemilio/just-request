use transport::{execute, Client, Pending, Reply};

#[tauri::command]
pub async fn send(
    client: tauri::State<'_, Client>,
    pending: tauri::State<'_, Pending>,
    request_id: String,
    method: String,
    url: String,
    headers: Vec<(String, String)>,
    body: String,
) -> Result<Reply, String> {
    pending
        .run(request_id, execute(&client, &method, &url, headers, body))
        .await
}

#[tauri::command]
pub fn cancel(pending: tauri::State<'_, Pending>, request_id: String) -> bool {
    pending.cancel(&request_id)
}
