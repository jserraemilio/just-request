use transport::{execute, Client, Reply};
#[tauri::command]
pub async fn send(
    client: tauri::State<'_, Client>,
    method: String,
    url: String,
    headers: Vec<(String, String)>,
    body: String,
) -> Result<Reply, String> {
    execute(&client, &method, &url, headers, body).await
}
