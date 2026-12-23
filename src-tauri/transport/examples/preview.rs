// The public UI can reach only DummyJSON. Never accept a destination host or
// follow a redirect from the preview, even if the caller bypasses the UI.
use reqwest::{Certificate, Client, Url};
use serde::Deserialize;
use std::io;
use std::time::Duration;

#[derive(Deserialize)]
struct Request {
    url: String,
    method: String,
    headers: Vec<(String, String)>,
    body: String,
}

fn destination(input: &str) -> Result<Url, &'static str> {
    let url = Url::parse(input).map_err(|_| "Invalid URL")?;
    if url.scheme() != "https"
        || url.host_str() != Some("dummyjson.com")
        || url.port().is_some()
        || !url.username().is_empty()
        || url.password().is_some()
    {
        return Err(
            "Web preview supports https://dummyjson.com only. Use the desktop app for other APIs.",
        );
    }
    Ok(url)
}

#[tokio::main(flavor = "current_thread")]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let r: Request = serde_json::from_reader(io::stdin())?;
    let url = destination(&r.url)?;
    if !matches!(
        r.method.as_str(),
        "GET" | "HEAD" | "POST" | "PUT" | "PATCH" | "DELETE" | "OPTIONS"
    ) {
        return Err("Unsupported preview method".into());
    }
    if r.headers.iter().any(|(key, _)| {
        !matches!(
            key.to_ascii_lowercase().as_str(),
            "accept" | "content-type" | "accept-language"
        )
    }) {
        return Err("Preview supports Accept, Content-Type and Accept-Language only. Use desktop for custom headers.".into());
    }
    let mut client = Client::builder()
        .timeout(Duration::from_secs(25))
        .redirect(reqwest::redirect::Policy::none());
    if let Some(path) = std::env::var_os("SSL_CERT_FILE") {
        for cert in Certificate::from_pem_bundle(&std::fs::read(path)?)? {
            client = client.add_root_certificate(cert);
        }
    }
    let reply =
        transport::execute(&client.build()?, &r.method, url.as_str(), r.headers, r.body).await?;
    serde_json::to_writer(io::stdout(), &reply)?;
    Ok(())
}

#[test]
fn restrict_preview_to_dummyjson() {
    assert!(destination("https://dummyjson.com/products?limit=2").is_ok());
    for url in [
        "https://dummyjson.com.example.com/",
        "http://dummyjson.com/",
        "https://dummyjson.com:8080/",
        "https://dummyjson.com@localhost/",
    ] {
        assert!(destination(url).is_err());
    }
}
