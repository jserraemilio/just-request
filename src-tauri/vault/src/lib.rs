//! Local protection for project secrets and complete recovery snapshots.
mod key;
use ring::{
    aead::{self, Aad, LessSafeKey, Nonce, UnboundKey},
    rand::{SecureRandom, SystemRandom},
};
use serde_json::{json, Value};
use std::{
    fs,
    io::Write,
    path::{Path, PathBuf},
    sync::OnceLock,
};
use tempfile::NamedTempFile;
use uuid::Uuid;
use zeroize::Zeroizing;

type Result<T> = std::result::Result<T, String>;
const KEY_ERROR: &str = "Cannot access the system credential store. Unlock it and retry.";
const INVALID: &str =
    "Protected data is missing, damaged or belongs to another account or project.";
const HEADER: &[u8] = b"JR-v1\0";
fn random<const N: usize>() -> Result<[u8; N]> {
    let mut bytes = [0; N];
    SystemRandom::new()
        .fill(&mut bytes)
        .map_err(|_| KEY_ERROR)?;
    Ok(bytes)
}
fn stage(path: &Path, bytes: &[u8]) -> Result<NamedTempFile> {
    let mut f = NamedTempFile::new_in(path.parent().ok_or(INVALID)?).map_err(|e| e.to_string())?;
    f.write_all(bytes)
        .and_then(|_| f.as_file().sync_all())
        .map_err(|e| e.to_string())?;
    Ok(f)
}
fn atomic(path: &Path, bytes: &[u8]) -> Result<()> {
    stage(path, bytes)?
        .persist(path)
        .map_err(|e| e.error.to_string())?;
    Ok(())
}

pub fn write_archive(path: &Path, bytes: &[u8]) -> Result<()> {
    atomic(path, bytes)
}

pub struct Vault {
    root: PathBuf,
    key: OnceLock<key::Key>,
}
impl Vault {
    pub fn new(root: PathBuf) -> Self {
        Self {
            root,
            key: OnceLock::new(),
        }
    }
    fn cipher(&self, create: bool) -> Result<LessSafeKey> {
        if self.key.get().is_none() {
            if create {
                fs::create_dir_all(&self.root).map_err(|e| e.to_string())?
            }
            let _ = self.key.set(key::load(&self.root, create)?);
        }
        let k = self.key.get().ok_or(KEY_ERROR)?;
        UnboundKey::new(&aead::AES_256_GCM, k.as_slice())
            .map(LessSafeKey::new)
            .map_err(|_| KEY_ERROR.into())
    }
    fn seal(&self, aad: &[u8], mut bytes: Vec<u8>) -> Result<Vec<u8>> {
        let nonce = random()?;
        self.cipher(true)?
            .seal_in_place_append_tag(
                Nonce::assume_unique_for_key(nonce),
                Aad::from(aad),
                &mut bytes,
            )
            .map_err(|_| INVALID)?;
        Ok([HEADER, &nonce, &bytes].concat())
    }
    fn open(&self, aad: &[u8], bytes: &[u8]) -> Result<Value> {
        let bytes = bytes.strip_prefix(HEADER).ok_or(INVALID)?;
        let (nonce, body) = bytes.split_at_checked(12).ok_or(INVALID)?;
        let mut buffer = Zeroizing::new(body.to_vec());
        let plain = self
            .cipher(false)?
            .open_in_place(
                Nonce::try_assume_unique_for_key(nonce).map_err(|_| INVALID)?,
                Aad::from(aad),
                &mut buffer,
            )
            .map_err(|_| INVALID)?;
        serde_json::from_slice(plain).map_err(|_| INVALID.into())
    }
    pub fn save_session(&self, file: &Path, data: &Value) -> Result<()> {
        let aad = session_aad(file)?;
        atomic(
            file,
            &self.seal(
                aad.as_bytes(),
                serde_json::to_vec(data).map_err(|_| INVALID)?,
            )?,
        )
    }
    pub fn read_session(&self, file: &Path, bytes: &[u8]) -> Result<Value> {
        if bytes.starts_with(HEADER) {
            return self.open(session_aad(file)?.as_bytes(), bytes);
        }
        // Upgrade old recovery files atomically, including saved and draft copies.
        let data: Value = serde_json::from_slice(bytes).map_err(|_| INVALID)?;
        if data["version"] != 1 || !data["project"].is_object() {
            return Err(INVALID.into());
        }
        self.save_session(file, &data)?;
        Ok(data)
    }
    fn blob(&self, id: Uuid) -> PathBuf {
        self.root.join(format!("{id}.bin"))
    }
    pub fn load_project(&self, file: &Path, bytes: &[u8]) -> Result<Value> {
        let mut project: Value =
            serde_json::from_slice(bytes).map_err(|_| "Invalid project file")?;
        let Some(id) = reference(&project)? else {
            return Ok(project);
        };
        let sealed = fs::read(self.blob(id)).map_err(|_| INVALID)?;
        let mut secrets = self.open(&project_aad(file, &project, id)?, &sealed)?;
        visit(&mut project, |key, value| {
            if value.is_string() {
                return Ok(());
            }
            if value["$secret"] != key || !secrets[&key].is_string() {
                return Err(INVALID.into());
            }
            *value = secrets[&key].take();
            Ok(())
        })?;
        project
            .as_object_mut()
            .ok_or(INVALID)?
            .remove("secretStore");
        Ok(project)
    }
    pub fn save_project(
        &self,
        file: &Path,
        mut project: Value,
        expected: Option<&Value>,
    ) -> Result<()> {
        if file.is_symlink() {
            return Err("Refusing symbolic link".into());
        }
        let old = match fs::read(file) {
            Ok(bytes) => {
                let current = self.load_project(file, &bytes)?;
                if expected.is_some_and(|p| p != &current) {
                    return Err("Project changed outside Just Request".into());
                }
                reference(&serde_json::from_slice(&bytes).map_err(|_| INVALID)?)?
            }
            Err(e) if e.kind() == std::io::ErrorKind::NotFound && expected.is_none() => None,
            Err(e) => return Err(e.to_string()),
        };
        let mut secrets = json!({});
        visit(&mut project, |key, value| {
            if value.as_str().ok_or(INVALID)?.is_empty() {
                return Ok(());
            }
            if !secrets[&key].is_null() {
                return Err(INVALID.into());
            }
            secrets[&key] = value.take();
            *value = json!({"$secret":key});
            Ok(())
        })?;
        let mut new_blob = None;
        if secrets != json!({}) {
            let id = Uuid::new_v4();
            let bytes = self.seal(
                &project_aad(file, &project, id)?,
                serde_json::to_vec(&secrets).map_err(|_| INVALID)?,
            )?;
            let path = self.blob(id);
            stage(&path, &bytes)?
                .persist_noclobber(&path)
                .map_err(|e| e.error.to_string())?;
            project["secretStore"] = json!(id.to_string());
            new_blob = Some(path);
        }
        // Commit the reference only after its encrypted payload is durable.
        if let Err(e) = atomic(
            file,
            &serde_json::to_vec_pretty(&project).map_err(|_| INVALID)?,
        ) {
            if let Some(path) = new_blob {
                let _ = fs::remove_file(path);
            }
            return Err(e);
        }
        if let Some(id) = old {
            let _ = fs::remove_file(self.blob(id));
        }
        Ok(())
    }
}
fn session_aad(path: &Path) -> Result<String> {
    Ok(format!(
        "session:v1:{}",
        path.file_name().and_then(|s| s.to_str()).ok_or(INVALID)?
    ))
}
fn project_aad(file: &Path, project: &Value, id: Uuid) -> Result<Vec<u8>> {
    serde_json::to_vec(&(
        "project:v1",
        file.parent()
            .ok_or(INVALID)?
            .canonicalize()
            .map_err(|e| e.to_string())?,
        project["id"].as_str().ok_or(INVALID)?,
        id.to_string(),
    ))
    .map_err(|_| INVALID.into())
}
fn reference(p: &Value) -> Result<Option<Uuid>> {
    p.get("secretStore")
        .map(|v| Uuid::parse_str(v.as_str().ok_or(INVALID)?).map_err(|_| INVALID.to_string()))
        .transpose()
}
fn visit(project: &mut Value, mut f: impl FnMut(String, &mut Value) -> Result<()>) -> Result<()> {
    // Also cover every environment that can supply an Auth placeholder.
    let mut names = std::collections::HashSet::new();
    let mut scan = |value: &Value| {
        if let Some(text) = value.as_str() {
            for part in text.split("{{").skip(1) {
                if let Some((name, _)) = part.split_once("}}") {
                    names.insert(name.trim().to_owned());
                }
            }
        }
    };
    let mut auth = |key: String, value: &mut Value| -> Result<()> {
        scan(value);
        f(key, value)?;
        scan(value);
        Ok(())
    };
    for r in project
        .get_mut("requests")
        .and_then(Value::as_array_mut)
        .ok_or(INVALID)?
    {
        let id = r["id"].as_str().ok_or(INVALID)?.to_owned();
        auth(format!("auth:{id}"), &mut r["token"])?;
        if let Some(headers) = r.get_mut("headers").and_then(Value::as_array_mut) {
            for (i, h) in headers.iter_mut().enumerate() {
                if matches!(
                    h["key"]
                        .as_str()
                        .unwrap_or("")
                        .trim()
                        .to_ascii_lowercase()
                        .as_str(),
                    "authorization" | "proxy-authorization"
                ) {
                    auth(format!("header:{i}:{id}"), &mut h["value"])?;
                    if let Some(raw) = h.get_mut("raw") {
                        auth(format!("raw:{i}:{id}"), raw)?;
                    }
                }
            }
        }
    }
    if let Some(bindings) = project.get_mut("bindings") {
        let mut vars = |scope: &mut Value, env: &str| -> Result<()> {
            for v in scope
                .get_mut("variables")
                .and_then(Value::as_array_mut)
                .ok_or(INVALID)?
            {
                if v["secret"] == true || names.contains(v["name"].as_str().ok_or(INVALID)?) {
                    let name = v["name"].as_str().ok_or(INVALID)?;
                    f(format!("variable:{env}:{name}"), &mut v["value"])?;
                }
            }
            Ok(())
        };
        vars(bindings, "")?;
        for env in bindings
            .get_mut("environments")
            .and_then(Value::as_array_mut)
            .ok_or(INVALID)?
        {
            let id = env["id"].as_str().ok_or(INVALID)?.to_owned();
            vars(env, &id)?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    fn fixture(root: &Path) -> Vault {
        let v = Vault::new(root.to_owned());
        v.key.set(Zeroizing::new([7u8; 32])).unwrap();
        v
    }

    #[test]
    fn migrate_project_and_reopen_without_leaking_credentials() {
        let d = tempfile::tempdir().unwrap();
        let file = d.path().join("just-request.json");
        let project = json!({"id":"p","bindings":{"variables":[
            {"name":"base","value":"visible"},
            {"name":"access","value":"private-global"},
            {"name":"locked","value":"private-locked","secret":true}],
            "environments":[{"id":"prod","variables":[{"name":"access","value":"private-env","secret":true}]}]},
            "requests":[{"id":"r","token":"private-token {{ access }}","headers":[{"key":"Authorization","value":"private-header","raw":"private-raw"}]}]});
        fs::write(&file, project.to_string()).unwrap();
        let v = fixture(d.path());
        v.save_project(&file, project.clone(), Some(&project))
            .unwrap();
        let bytes = fs::read(&file).unwrap();
        assert!(String::from_utf8_lossy(&bytes).contains("visible"));
        for entry in fs::read_dir(d.path()).unwrap() {
            assert!(
                !String::from_utf8_lossy(&fs::read(entry.unwrap().path()).unwrap())
                    .contains("private-")
            );
        }
        assert_eq!(
            fixture(d.path()).load_project(&file, &bytes).unwrap(),
            project
        );
        assert!(v
            .save_project(&file, project.clone(), Some(&json!({})))
            .is_err());
        assert_eq!(fs::read(&file).unwrap(), bytes);
        let id = reference(&serde_json::from_slice(&bytes).unwrap())
            .unwrap()
            .unwrap();
        v.save_project(&file, project.clone(), Some(&project))
            .unwrap();
        assert!(!v.blob(id).exists());
        assert!(v.load_project(&file, &bytes).is_err());
    }

    #[test]
    fn session_restores_both_versions_and_detects_damage() {
        let d = tempfile::tempdir().unwrap();
        let file = d.path().join("project-a.json");
        let v = fixture(d.path());
        let data = json!({"version":1,"project":{"token":"private-draft"},"saved":{"token":"private-saved"}});
        let plain = serde_json::to_vec(&data).unwrap();
        fs::write(&file, &plain).unwrap();
        assert_eq!(v.read_session(&file, &plain).unwrap(), data);
        let bytes = fs::read(&file).unwrap();
        assert!(!String::from_utf8_lossy(&bytes).contains("private-"));
        assert_eq!(fixture(d.path()).read_session(&file, &bytes).unwrap(), data);
        assert!(v.read_session(Path::new("other.json"), &bytes).is_err());
        assert!(Vault::new(d.path().to_owned())
            .read_session(&file, &bytes)
            .is_err());
        v.save_session(&file, &data).unwrap();
        let mut next = fs::read(&file).unwrap();
        assert_ne!(bytes, next);
        *next.last_mut().unwrap() ^= 1;
        assert!(v.read_session(&file, &next).is_err());
    }

    #[cfg(windows)]
    #[test]
    fn dpapi_restart() {
        let d = tempfile::tempdir().unwrap();
        let file = d.path().join("session.json");
        let data = json!({"token":"private"});
        Vault::new(d.path().to_owned())
            .save_session(&file, &data)
            .unwrap();
        assert_eq!(
            Vault::new(d.path().to_owned())
                .read_session(&file, &fs::read(&file).unwrap())
                .unwrap(),
            data
        );
    }
}
