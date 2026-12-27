mod pending;
pub use pending::Pending;
pub use reqwest::Client;
use reqwest::Method;
use serde::Serialize;
use std::time::Instant;

#[derive(Serialize)]
pub struct Reply {
    status: u16,
    reason: String,
    ms: u128,
    size: usize,
    headers: Vec<(String, String)>,
    body: String,
}

pub async fn execute(
    client: &Client,
    method: &str,
    url: &str,
    headers: Vec<(String, String)>,
    body: String,
) -> Result<Reply, String> {
    let start = Instant::now();
    let mut builder = client.request(method.parse::<Method>().map_err(|e| e.to_string())?, url);
    for (key, value) in headers {
        if key.eq_ignore_ascii_case("content-length")
            || key.eq_ignore_ascii_case("transfer-encoding")
        {
            return Err("Body framing is calculated automatically".into());
        }
        builder = builder.header(key, value);
    }
    let mut response = builder
        .body(body)
        .send()
        .await
        .map_err(|e| e.without_url().to_string())?;
    let status = response.status();
    let headers = response
        .headers()
        .iter()
        .map(|(k, v)| {
            (
                k.to_string(),
                String::from_utf8_lossy(v.as_bytes()).into_owned(),
            )
        })
        .collect();
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|e| e.to_string())? {
        if bytes.len() + chunk.len() > 20 * 1024 * 1024 {
            return Err("Response exceeds 20 MiB".into());
        }
        bytes.extend_from_slice(&chunk);
    }
    Ok(Reply {
        status: status.as_u16(),
        reason: status.canonical_reason().unwrap_or("").into(),
        ms: start.elapsed().as_millis(),
        size: bytes.len(),
        headers,
        body: String::from_utf8_lossy(&bytes).into_owned(),
    })
}
pub use reqwest::redirect;
#[cfg(test)]
mod tests {
    use super::*;
    use std::{
        io::{Read, Write},
        net::TcpListener,
    };
    #[tokio::test]
    async fn custom_headers_and_http_errors() {
        let server = TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}/users?x=1&x=2", server.local_addr().unwrap());
        let thread = std::thread::spawn(move || {
            let (mut conn, _) = server.accept().unwrap();
            let mut data = Vec::new();
            while !data.ends_with(b"hello") {
                let mut buf = [0; 512];
                let n = conn.read(&mut buf).unwrap();
                assert!(n > 0);
                data.extend_from_slice(&buf[..n]);
            }
            let text = String::from_utf8(data).unwrap().to_lowercase();
            assert!(text.contains("post /users?x=1&x=2"));
            assert!(text.contains("host: test.local"));
            assert!(text.contains("user-agent: custom"));
            assert!(text.contains("authorization: bearer dev-only"));
            conn.write_all(b"HTTP/1.1 422 Unprocessable Entity\r\nContent-Length: 3\r\n\r\nbad")
                .unwrap();
        });
        let reply = execute(
            &Client::builder().no_proxy().build().unwrap(),
            "POST",
            &url,
            vec![
                ("Host".into(), "test.local".into()),
                ("User-Agent".into(), "custom".into()),
                ("Authorization".into(), "Bearer dev-only".into()),
            ],
            "hello".into(),
        )
        .await
        .unwrap();
        assert_eq!(reply.status, 422);
        assert_eq!(reply.body, "bad");
        thread.join().unwrap()
    }
}
