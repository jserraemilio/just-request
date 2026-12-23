use std::{collections::HashMap, future::Future, sync::Mutex};
use tokio_util::sync::CancellationToken;

#[derive(Default)]
pub struct Pending(Mutex<HashMap<String, CancellationToken>>);

impl Pending {
    pub fn cancel(&self, id: &str) -> bool {
        if let Some(token) = self.0.lock().unwrap().get(id) {
            token.cancel();
            return true;
        }
        false
    }

    // Drop the entire HTTP future, including any outstanding response body read.
    pub async fn run<T>(
        &self,
        id: String,
        operation: impl Future<Output = Result<T, String>>,
    ) -> Result<T, String> {
        let token = CancellationToken::new();
        {
            let mut active = self.0.lock().unwrap();
            if active.contains_key(&id) {
                return Err("Duplicate request ID".into());
            }
            active.insert(id.clone(), token.clone());
        }
        let result = token.run_until_cancelled(operation).await;
        self.0.lock().unwrap().remove(&id);
        result.unwrap_or_else(|| Err("Request cancelled".into()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{execute, Client};
    use std::{
        io::{Read, Write},
        net::TcpListener,
        time::Duration,
    };

    #[tokio::test]
    async fn cancellation_interrupts_a_stalled_body() {
        let server = TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}/", server.local_addr().unwrap());
        let (ready, waiting) = tokio::sync::oneshot::channel();
        let thread = std::thread::spawn(move || {
            let (mut socket, _) = server.accept().unwrap();
            socket
                .set_read_timeout(Some(Duration::from_secs(3)))
                .unwrap();
            let mut bytes = [0; 1024];
            assert!(socket.read(&mut bytes).unwrap() > 0);
            socket
                .write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 10000\r\n\r\na")
                .unwrap();
            ready.send(()).unwrap();
            assert_eq!(socket.read(&mut bytes).unwrap(), 0);
        });
        let active = Pending::default();
        let client = Client::builder()
            .no_proxy()
            .timeout(Duration::from_secs(5))
            .build()
            .unwrap();
        let task = active.run(
            "first".into(),
            execute(&client, "GET", &url, vec![], String::new()),
        );
        let cancel = async {
            waiting.await.unwrap();
            tokio::time::sleep(Duration::from_millis(30)).await;
            assert!(!active.cancel("other"));
            assert!(active.cancel("first"));
        };
        let (result, ()) = tokio::join!(task, cancel);
        assert_eq!(result.err().as_deref(), Some("Request cancelled"));
        assert!(!active.cancel("first"));
        tokio::task::spawn_blocking(move || thread.join().unwrap())
            .await
            .unwrap();
    }
}
