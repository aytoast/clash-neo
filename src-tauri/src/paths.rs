use std::fs;
use std::path::{Path, PathBuf};

#[derive(Clone, Debug)]
pub struct AppPaths {
    pub data_dir: PathBuf,
    pub resource_dir: PathBuf,
}

impl AppPaths {
    pub fn resolve(
        tauri_resource_dir: Option<PathBuf>,
        tauri_app_data_dir: Option<PathBuf>,
    ) -> Self {
        let data_dir = if let Ok(custom) = std::env::var("CLASH_NEO_DATA_DIR") {
            let trimmed = custom.trim();
            if !trimmed.is_empty() {
                PathBuf::from(trimmed)
            } else {
                tauri_app_data_dir.unwrap_or_else(default_data_dir)
            }
        } else {
            tauri_app_data_dir.unwrap_or_else(default_data_dir)
        };

        let resource_dir = tauri_resource_dir
            .filter(|p| p.join("sidecar").exists() || p.join("files").exists())
            .or_else(|| {
                std::env::current_exe().ok().and_then(|exe| {
                    let parent = exe.parent()?;
                    if parent.join("sidecar").exists() || parent.join("files").exists() {
                        Some(parent.to_path_buf())
                    } else if parent.join("resources").join("sidecar").exists() {
                        Some(parent.join("resources"))
                    } else {
                        None
                    }
                })
            })
            .unwrap_or_else(|| {
                let cwd_extra = PathBuf::from("extra");
                if cwd_extra.exists() {
                    cwd_extra
                } else {
                    PathBuf::from("../extra")
                }
            });

        Self {
            data_dir,
            resource_dir,
        }
    }

    pub fn ensure_dirs(&self) -> Result<(), String> {
        for sub in ["", "profiles", "override", "work", "themes", "logs"] {
            let dir = if sub.is_empty() {
                self.data_dir.clone()
            } else {
                self.data_dir.join(sub)
            };
            fs::create_dir_all(&dir)
                .map_err(|e| format!("Failed to create dir {}: {e}", dir.display()))?;
        }
        Ok(())
    }

    pub fn config_path(&self) -> PathBuf {
        self.data_dir.join("config.yaml")
    }

    pub fn mihomo_config_path(&self) -> PathBuf {
        self.data_dir.join("mihomo.yaml")
    }

    pub fn profile_config_path(&self) -> PathBuf {
        self.data_dir.join("profile.yaml")
    }

    pub fn profile_file_path(&self, id: &str) -> PathBuf {
        self.data_dir.join("profiles").join(format!("{id}.yaml"))
    }

    pub fn override_config_path(&self) -> PathBuf {
        self.data_dir.join("override.yaml")
    }

    pub fn override_file_path(&self, id: &str, ext: &str) -> PathBuf {
        self.data_dir.join("override").join(format!("{id}.{ext}"))
    }

    pub fn work_dir(&self) -> PathBuf {
        self.data_dir.join("work")
    }

    pub fn work_config_path(&self) -> PathBuf {
        self.work_dir().join("config.yaml")
    }

    pub fn traffic_db_path(&self) -> PathBuf {
        self.data_dir.join("traffic-usage.db")
    }

    pub fn proxy_catalog_path(&self) -> PathBuf {
        self.data_dir.join("proxy-catalog.json")
    }

    pub fn proxy_health_path(&self) -> PathBuf {
        self.data_dir.join("proxy-health.json")
    }

    pub fn agent_control_path(&self) -> PathBuf {
        self.data_dir.join("agent-control.json")
    }

    #[allow(dead_code)]
    pub fn themes_dir(&self) -> PathBuf {
        self.data_dir.join("themes")
    }

    pub fn mihomo_bin_path(&self) -> PathBuf {
        #[cfg(target_os = "android")]
        if let Some(dir) = std::env::var_os("CLASH_NEO_NATIVE_LIB_DIR") {
            let installed = PathBuf::from(dir).join("libmihomo.so");
            if installed.is_file() {
                return installed;
            }
        }

        #[cfg(target_os = "windows")]
        let bin = "mihomo.exe";
        #[cfg(not(target_os = "windows"))]
        let bin = "mihomo";

        let sidecar = self.resource_dir.join("sidecar").join(bin);
        if sidecar.exists() {
            return sidecar;
        }
        #[cfg(target_os = "android")]
        {
            let local_bin = self.data_dir.join("bin").join("mihomo");
            if local_bin.exists() {
                return local_bin;
            }
            let lib_so = self.resource_dir.join("libmihomo.so");
            if lib_so.exists() {
                return lib_so;
            }
        }
        sidecar
    }

    pub fn ensure_geo_files(&self) {
        let work = self.work_dir();
        let _ = fs::create_dir_all(&work);
        for name in ["geoip.metadb", "geosite.dat"] {
            let dst = work.join(name);
            if dst.exists() {
                continue;
            }
            let src = self.resource_dir.join("files").join(name);
            if src.exists() {
                let _ = fs::copy(&src, &dst);
            }
        }
    }
}

fn default_data_dir() -> PathBuf {
    if let Some(base) = directories::BaseDirs::new() {
        return base.config_dir().join("clash-neo");
    }
    Path::new(".").join("clash-neo-data")
}
