mod db;

use std::{
    env,
    path::PathBuf,
    process::{Command, Stdio},
};
use tauri::Manager;

type AppResult<T> = Result<T, String>;

fn parse_port_from_orchestrator_url(url: Option<&str>) -> Option<String> {
    let value = url?.trim();
    if value.is_empty() {
        return None;
    }

    let without_scheme = value.split("://").nth(1).unwrap_or(value);
    let host_and_path = without_scheme.split('/').next().unwrap_or(without_scheme);
    let port = host_and_path.rsplit_once(':')?.1.trim();
    if port.is_empty() || !port.chars().all(|character| character.is_ascii_digit()) {
        return None;
    }

    Some(port.to_string())
}

fn resolve_node_binary() -> Option<PathBuf> {
    let path_candidates = env::var_os("PATH")
        .into_iter()
        .flat_map(|paths| env::split_paths(&paths).collect::<Vec<_>>())
        .flat_map(|directory| {
            let mut candidates = vec![directory.join("node")];
            if cfg!(target_os = "windows") {
                candidates.push(directory.join("node.exe"));
            }
            candidates
        });

    let platform_candidates = [
        PathBuf::from("/opt/homebrew/bin/node"),
        PathBuf::from("/usr/local/bin/node"),
        PathBuf::from("/opt/local/bin/node"),
        PathBuf::from("node"),
    ];

    path_candidates
        .chain(platform_candidates)
        .find(|candidate| candidate.exists() || candidate == &PathBuf::from("node"))
}

fn resolve_npm_binary() -> Option<PathBuf> {
    let path_candidates = env::var_os("PATH")
        .into_iter()
        .flat_map(|paths| env::split_paths(&paths).collect::<Vec<_>>())
        .flat_map(|directory| {
            let mut candidates = vec![directory.join("npm")];
            if cfg!(target_os = "windows") {
                candidates.push(directory.join("npm.cmd"));
                candidates.push(directory.join("npm.exe"));
            }
            candidates
        });

    let platform_candidates = [
        PathBuf::from("/opt/homebrew/bin/npm"),
        PathBuf::from("/usr/local/bin/npm"),
        PathBuf::from("/opt/local/bin/npm"),
        PathBuf::from("npm"),
    ];

    path_candidates
        .chain(platform_candidates)
        .find(|candidate| candidate.exists() || candidate == &PathBuf::from("npm"))
}

fn orchestrator_dependencies_installed(orchestrator_dir: &PathBuf) -> bool {
    orchestrator_dir
        .join("node_modules")
        .join("better-sqlite3")
        .join("package.json")
        .exists()
}

#[tauri::command]
fn open_external_url(url: String) -> AppResult<bool> {
    let trimmed = url.trim();
    if trimmed.is_empty() {
        return Err("The URL is empty.".to_string());
    }

    let mut command = if cfg!(target_os = "windows") {
        let mut cmd = Command::new("cmd");
        cmd.args(["/C", "start", "", trimmed]);
        cmd
    } else if cfg!(target_os = "macos") {
        let mut cmd = Command::new("open");
        cmd.arg(trimmed);
        cmd
    } else {
        let mut cmd = Command::new("xdg-open");
        cmd.arg(trimmed);
        cmd
    };

    command
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map(|_| true)
        .map_err(|error| format!("Could not open the external URL. {error}"))
}

#[tauri::command]
fn install_local_orchestrator_dependencies() -> AppResult<bool> {
    let root_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .ok_or_else(|| "Could not resolve the infinityNotes project root.".to_string())?
        .to_path_buf();
    let orchestrator_dir = root_dir.join("orchestrator");
    let package_json_path = orchestrator_dir.join("package.json");

    if !package_json_path.exists() {
        return Err(format!(
            "Could not find the orchestrator package at {}.",
            package_json_path.to_string_lossy()
        ));
    }

    if orchestrator_dependencies_installed(&orchestrator_dir) {
        return Ok(true);
    }

    let npm_binary = resolve_npm_binary().ok_or_else(|| {
        "Could not find npm. Install Node.js and make sure npm is available on this machine."
            .to_string()
    })?;

    let status = Command::new(npm_binary)
        .arg("install")
        .current_dir(&orchestrator_dir)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .map_err(|error| format!("Could not install the local AI service dependencies. {error}"))?;

    if !status.success() {
        return Err(
            "The local AI service dependencies could not be installed. Check your Node.js/npm setup and try again."
                .to_string(),
        );
    }

    if !orchestrator_dependencies_installed(&orchestrator_dir) {
        return Err(
            "The local AI service dependencies did not finish installing correctly."
                .to_string(),
        );
    }

    Ok(true)
}

#[tauri::command]
fn start_local_orchestrator(orchestrator_url: Option<String>) -> AppResult<bool> {
    let root_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .ok_or_else(|| "Could not resolve the infinityNotes project root.".to_string())?
        .to_path_buf();
    let orchestrator_dir = root_dir.join("orchestrator");
    let server_path = orchestrator_dir.join("server.mjs");

    if !server_path.exists() {
        return Err(format!(
            "Could not find the local orchestrator at {}.",
            server_path.to_string_lossy()
        ));
    }

    if !orchestrator_dependencies_installed(&orchestrator_dir) {
        return Err(
            "The local AI service dependencies are not installed yet. Install them first."
                .to_string(),
        );
    }

    let node_binary = resolve_node_binary().ok_or_else(|| {
        "Could not find a Node.js binary. Install Node.js and make sure `node` is available, or on macOS install it through Homebrew or the official installer.".to_string()
    })?;

    let mut command = Command::new(node_binary);
    command
        .arg(&server_path)
        .current_dir(&orchestrator_dir)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());

    if let Some(port) = parse_port_from_orchestrator_url(orchestrator_url.as_deref()) {
        command.env("PORT", port);
    }

    command
        .spawn()
        .map(|_| true)
        .map_err(|error| {
            format!(
                "Could not start the local orchestrator. Make sure Node.js is installed and available on this machine. {error}"
            )
        })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app_state = db::create_app_state();
    if let Err(error) = db::initialize_database(&app_state) {
        panic!("failed to initialize local infinityNotes database: {error}");
    }

    tauri::Builder::default()
        .setup(|app| {
            if let Some(window) = app.get_webview_window("main") {
                let background = tauri::window::Color(8, 11, 16, 255);
                let _ = window.set_background_color(Some(background));
            }

            Ok(())
        })
        .manage(app_state)
        .invoke_handler(tauri::generate_handler![
            db::bootstrap_local_session,
            db::get_local_db_path,
            db::local_db_execute,
            install_local_orchestrator_dependencies,
            open_external_url,
            start_local_orchestrator
        ])
        .run(tauri::generate_context!())
        .expect("error while running infinityNotes");
}
