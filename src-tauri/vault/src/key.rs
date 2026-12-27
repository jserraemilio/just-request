use crate::{random, Result, KEY_ERROR};
use std::path::Path;
use zeroize::Zeroizing;

pub type Key = Zeroizing<[u8; 32]>;

pub fn load(folder: &Path, create: bool) -> Result<Key> {
    let file = folder.join("key.v1");
    match std::fs::read(&file) {
        Ok(data) => platform::unlock(&data),
        Err(e) if create && e.kind() == std::io::ErrorKind::NotFound => {
            let key = Zeroizing::new(random()?);
            let wrapped = platform::protect(&key)?;
            // Never replace an existing key, including a concurrent first launch.
            let tmp = crate::stage(&file, &wrapped)?;
            if let Err(e) = tmp.persist_noclobber(&file) {
                if e.error.kind() == std::io::ErrorKind::AlreadyExists {
                    return load(folder, false);
                }
                return Err(KEY_ERROR.into());
            }
            Ok(key)
        }
        _ => Err(KEY_ERROR.into()),
    }
}

#[cfg(windows)]
mod platform {
    use super::*;
    use std::ptr::{null, null_mut};
    use windows_sys::Win32::{
        Foundation::LocalFree,
        Security::Cryptography::{
            CryptProtectData, CryptUnprotectData, CRYPTPROTECT_UI_FORBIDDEN, CRYPT_INTEGER_BLOB,
        },
    };

    fn dpapi(bytes: &[u8], encrypt: bool) -> Result<Zeroizing<Vec<u8>>> {
        let input = CRYPT_INTEGER_BLOB {
            cbData: bytes.len().try_into().map_err(|_| KEY_ERROR)?,
            pbData: bytes.as_ptr().cast_mut(),
        };
        let mut output = CRYPT_INTEGER_BLOB {
            cbData: 0,
            pbData: null_mut(),
        };
        // DPAPI allocates the result with LocalAlloc. Only the current user
        // can unwrap it. Neither the machine scope nor interactive UI is used.
        unsafe {
            let ok = if encrypt {
                CryptProtectData(
                    &input,
                    null(),
                    null(),
                    null(),
                    null(),
                    CRYPTPROTECT_UI_FORBIDDEN,
                    &mut output,
                )
            } else {
                CryptUnprotectData(
                    &input,
                    null_mut(),
                    null(),
                    null(),
                    null(),
                    CRYPTPROTECT_UI_FORBIDDEN,
                    &mut output,
                )
            };
            if ok == 0 || output.pbData.is_null() {
                return Err(KEY_ERROR.into());
            }
            let raw = std::slice::from_raw_parts_mut(output.pbData, output.cbData as usize);
            let result = Zeroizing::new(raw.to_vec());
            zeroize::Zeroize::zeroize(raw);
            LocalFree(output.pbData.cast());
            Ok(result)
        }
    }
    pub fn protect(key: &Key) -> Result<Vec<u8>> {
        Ok(dpapi(key.as_slice(), true)?.to_vec())
    }
    pub fn unlock(data: &[u8]) -> Result<Key> {
        let plain = dpapi(data, false)?;
        Ok(Zeroizing::new(
            plain.as_slice().try_into().map_err(|_| KEY_ERROR)?,
        ))
    }
}
#[cfg(any(target_os = "macos", target_os = "linux"))]
mod platform {
    use super::*;
    fn entry(id: &[u8]) -> Result<keyring::Entry> {
        let id = uuid::Uuid::from_slice(id).map_err(|_| KEY_ERROR)?;
        keyring::Entry::new("dev.justrequest.desktop", &id.to_string())
            .map_err(|_| KEY_ERROR.into())
    }
    pub fn protect(key: &Key) -> Result<Vec<u8>> {
        let id = uuid::Uuid::new_v4().as_bytes().to_vec();
        entry(&id)?
            .set_secret(key.as_slice())
            .map_err(|_| KEY_ERROR)?;
        if unlock(&id)? != *key {
            return Err(KEY_ERROR.into());
        }
        Ok(id)
    }
    pub fn unlock(data: &[u8]) -> Result<Key> {
        let plain = Zeroizing::new(entry(data)?.get_secret().map_err(|_| KEY_ERROR)?);
        Ok(Zeroizing::new(
            plain.as_slice().try_into().map_err(|_| KEY_ERROR)?,
        ))
    }
}
