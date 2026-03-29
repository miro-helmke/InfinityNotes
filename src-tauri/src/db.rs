use std::{
    collections::BTreeMap,
    fs,
    path::{Path, PathBuf},
};

use chrono::{SecondsFormat, Utc};
use rusqlite::{
    params, params_from_iter, Connection, OptionalExtension,
    types::Value as SqlValue,
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::State;
use uuid::Uuid;

const SCHEMA_SQL: &str = include_str!("../../local-db/schema.sql");
const LOCAL_PROFILE_ID: &str = "00000000-0000-4000-8000-000000000001";
const LOCAL_EMAIL: &str = "local@infinitynotes.app";
const DEFAULT_WORKSPACE_TITLE: &str = "Research Canvas";
const GENERAL_THREAD_TITLE: &str = "General";
const DEFAULT_FOLDER_SPECS: [(&str, &str); 3] = [
    ("General", "#64748b"),
    ("School / Study", "#2563eb"),
    ("Personal", "#7c3aed"),
];

type AppResult<T> = Result<T, String>;

#[derive(Clone)]
pub struct AppState {
    pub db_path: PathBuf,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppConfigRecord {
    pub env_path: String,
    pub gemini_api_key: String,
    pub gemini_model: String,
    pub gemini_min_request_interval_ms: i64,
    pub is_complete: bool,
    pub onboarding_seen: bool,
    pub orchestrator_url: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct AppConfigUpdateValues {
    pub gemini_api_key: Option<String>,
    pub gemini_model: Option<String>,
    pub gemini_min_request_interval_ms: Option<i64>,
    pub onboarding_seen: Option<bool>,
    pub orchestrator_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LocalSession {
    pub profile_id: String,
    pub started_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LocalUserMetadata {
    pub display_name: Option<String>,
    pub username: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LocalAuthUser {
    pub email: Option<String>,
    pub id: String,
    pub user_metadata: LocalUserMetadata,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BootstrapSessionResponse {
    pub session: LocalSession,
    pub user: LocalAuthUser,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProfileRecord {
    pub active_theme: String,
    pub avatar_seed: Option<String>,
    pub created_at: String,
    pub current_streak: i64,
    pub display_name: Option<String>,
    pub email: Option<String>,
    pub id: String,
    pub longest_streak: i64,
    pub points_balance: i64,
    pub updated_at: String,
    pub username: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FolderRecord {
    pub color: String,
    pub created_at: String,
    pub id: String,
    pub owner_id: String,
    pub parent_id: Option<String>,
    pub project_id: String,
    pub title: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NoteRecord {
    pub content: String,
    pub created_at: String,
    pub folder_id: String,
    pub id: String,
    pub is_pinned: bool,
    pub owner_id: String,
    pub project_id: String,
    pub tags: Vec<String>,
    pub title: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskRecord {
    pub completed_at: Option<String>,
    pub created_at: String,
    pub description: Option<String>,
    pub due_date: Option<String>,
    pub folder_id: String,
    pub id: String,
    pub owner_id: String,
    pub points_awarded: bool,
    pub priority: String,
    pub project_id: String,
    pub status: String,
    pub title: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PointEventRecord {
    pub created_at: String,
    pub id: String,
    pub points: i64,
    pub source_id: Option<String>,
    pub source_type: String,
    pub user_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WorkspaceRecord {
    pub created_at: String,
    pub id: String,
    pub is_default: bool,
    pub owner_id: String,
    pub title: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CanvasItemRecord {
    pub content: String,
    pub created_at: String,
    pub height: f64,
    pub id: String,
    pub meta: Value,
    pub owner_id: String,
    pub position_x: f64,
    pub position_y: f64,
    pub title: String,
    pub r#type: String,
    pub updated_at: String,
    pub width: f64,
    pub workspace_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CanvasConnectionRecord {
    pub created_at: String,
    pub id: String,
    pub label: Option<String>,
    pub owner_id: String,
    pub source_item_id: String,
    pub target_item_id: String,
    pub updated_at: String,
    pub workspace_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PromptRecord {
    pub created_at: String,
    pub id: String,
    pub prompt_text: String,
    pub target_item_ids: Value,
    pub user_id: String,
    pub workspace_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatThreadRecord {
    pub archived_at: Option<String>,
    pub created_at: String,
    pub id: String,
    pub last_active_at: String,
    pub owner_id: String,
    pub project_id: String,
    pub summary: String,
    pub title: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatMessageRecord {
    pub content: String,
    pub created_at: String,
    pub id: String,
    pub owner_id: String,
    pub project_id: String,
    pub role: String,
    pub thread_id: String,
    pub tool_calls: Value,
    pub tool_results: Value,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatContextPinRecord {
    pub created_at: String,
    pub entity_id: String,
    pub entity_type: String,
    pub id: String,
    pub owner_id: String,
    pub project_id: String,
    pub thread_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectOverviewRecord {
    pub active_tasks: Vec<String>,
    pub created_at: String,
    pub current_status: String,
    pub key_risks: Vec<String>,
    pub next_milestones: Vec<String>,
    pub open_questions: Vec<String>,
    pub owner_id: String,
    pub project_id: String,
    pub recent_decisions: Vec<String>,
    pub updated_at: String,
    pub vision: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectMemoryRecord {
    pub content: String,
    pub created_at: String,
    pub id: String,
    pub kind: String,
    pub metadata: Value,
    pub owner_id: String,
    pub project_id: String,
    pub scope: String,
    pub source_entity_id: Option<String>,
    pub source_entity_type: Option<String>,
    pub thread_id: Option<String>,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectSearchResultRecord {
    pub entity_id: String,
    pub entity_type: String,
    pub rank: f64,
    pub snippet: String,
    pub title: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImportReport {
    pub active_profile_id: String,
    pub db_path: String,
    pub imported_counts: BTreeMap<String, usize>,
}

#[derive(Debug, Default, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SupabaseImportSnapshot {
    #[serde(default)]
    pub activities: Vec<Value>,
    #[serde(default)]
    pub canvas_connections: Vec<Value>,
    #[serde(default)]
    pub canvas_items: Vec<Value>,
    #[serde(default)]
    pub chat_context_pins: Vec<Value>,
    #[serde(default)]
    pub chat_messages: Vec<Value>,
    #[serde(default)]
    pub chat_threads: Vec<Value>,
    #[serde(default)]
    pub folders: Vec<Value>,
    #[serde(default)]
    pub friendships: Vec<Value>,
    #[serde(default)]
    pub migration_warnings: Vec<Value>,
    #[serde(default)]
    pub notes: Vec<Value>,
    #[serde(default)]
    pub notifications: Vec<Value>,
    #[serde(default)]
    pub point_events: Vec<Value>,
    #[serde(default)]
    pub profiles: Vec<Value>,
    #[serde(default)]
    pub project_memories: Vec<Value>,
    #[serde(default)]
    pub project_overviews: Vec<Value>,
    #[serde(default)]
    pub prompts: Vec<Value>,
    #[serde(default)]
    pub shared_items: Vec<Value>,
    #[serde(default)]
    pub tasks: Vec<Value>,
    #[serde(default)]
    pub workspaces: Vec<Value>,
}

#[derive(Debug, Default, Deserialize)]
struct ProfileUpdateValues {
    active_theme: Option<String>,
    display_name: Option<Option<String>>,
    username: Option<Option<String>>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct FolderCreatePayload {
    user_id: String,
    values: FolderCreateValues,
}

#[derive(Debug, Deserialize)]
struct FolderCreateValues {
    color: String,
    parent_id: Option<String>,
    project_id: String,
    title: String,
}

#[derive(Debug, Default, Deserialize)]
struct FolderUpdateValues {
    color: Option<String>,
    parent_id: Option<Option<String>>,
    title: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct FolderDeletePayload {
    fallback_folder_id: String,
    folder_id: String,
    project_id: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ProjectPayload {
    project_id: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct NoteGetPayload {
    note_id: String,
    project_id: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct NoteCreatePayload {
    user_id: String,
    values: NoteCreateValues,
}

#[derive(Debug, Deserialize)]
struct NoteCreateValues {
    content: String,
    folder_id: String,
    is_pinned: bool,
    project_id: String,
    tags: Vec<String>,
    title: String,
}

#[derive(Debug, Default, Deserialize)]
struct NoteUpdateValues {
    content: Option<String>,
    folder_id: Option<String>,
    is_pinned: Option<bool>,
    project_id: Option<String>,
    tags: Option<Vec<String>>,
    title: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct NoteUpdatePayload {
    note_id: String,
    values: NoteUpdateValues,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct IdPayload {
    id: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct TaskCreatePayload {
    user_id: String,
    values: TaskCreateValues,
}

#[derive(Debug, Deserialize)]
struct TaskCreateValues {
    description: Option<String>,
    due_date: Option<String>,
    folder_id: String,
    priority: String,
    project_id: String,
    status: String,
    title: String,
}

#[derive(Debug, Default, Deserialize)]
struct TaskUpdateValues {
    description: Option<Option<String>>,
    due_date: Option<Option<String>>,
    folder_id: Option<String>,
    priority: Option<String>,
    project_id: Option<String>,
    status: Option<String>,
    title: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct TaskUpdatePayload {
    task_id: String,
    values: TaskUpdateValues,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct WorkspaceCreatePayload {
    user_id: String,
    values: WorkspaceCreateValues,
}

#[derive(Debug, Deserialize)]
struct WorkspaceCreateValues {
    is_default: bool,
    title: String,
}

#[derive(Debug, Default, Deserialize)]
struct WorkspaceUpdateValues {
    is_default: Option<bool>,
    title: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct WorkspaceUpdatePayload {
    values: WorkspaceUpdateValues,
    workspace_id: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct WorkspaceDeletePayload {
    workspace_id: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct CanvasItemsPayload {
    workspace_id: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct CanvasItemCreatePayload {
    owner_id: String,
    values: CanvasItemCreateValues,
}

#[derive(Debug, Deserialize)]
struct CanvasItemCreateValues {
    content: String,
    height: f64,
    meta: Value,
    position_x: f64,
    position_y: f64,
    title: String,
    r#type: String,
    width: f64,
    workspace_id: String,
}

#[derive(Debug, Default, Deserialize)]
struct CanvasItemUpdateValues {
    content: Option<String>,
    height: Option<f64>,
    meta: Option<Value>,
    position_x: Option<f64>,
    position_y: Option<f64>,
    title: Option<String>,
    r#type: Option<String>,
    width: Option<f64>,
    workspace_id: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct CanvasItemUpdatePayload {
    item_id: String,
    values: CanvasItemUpdateValues,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PromptCreatePayload {
    user_id: String,
    values: PromptCreateValues,
}

#[derive(Debug, Deserialize)]
struct PromptCreateValues {
    prompt_text: String,
    target_item_ids: Value,
    workspace_id: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct CanvasConnectionCreatePayload {
    owner_id: String,
    values: CanvasConnectionCreateValues,
}

#[derive(Debug, Deserialize)]
struct CanvasConnectionCreateValues {
    label: Option<String>,
    source_item_id: String,
    target_item_id: String,
    workspace_id: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ThreadPayload {
    thread_id: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ChatThreadCreatePayload {
    owner_id: String,
    values: ChatThreadCreateValues,
}

#[derive(Debug, Deserialize)]
struct ChatThreadCreateValues {
    project_id: String,
    summary: String,
    title: String,
}

#[derive(Debug, Default, Deserialize)]
struct ChatThreadUpdateValues {
    archived_at: Option<Option<String>>,
    last_active_at: Option<String>,
    summary: Option<String>,
    title: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ChatThreadUpdatePayload {
    thread_id: String,
    values: ChatThreadUpdateValues,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ChatMessageCreatePayload {
    owner_id: String,
    values: ChatMessageCreateValues,
}

#[derive(Debug, Deserialize)]
struct ChatMessageCreateValues {
    content: String,
    project_id: String,
    role: String,
    thread_id: String,
    tool_calls: Value,
    tool_results: Value,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ChatContextPinCreatePayload {
    owner_id: String,
    values: ChatContextPinCreateValues,
}

#[derive(Debug, Deserialize)]
struct ChatContextPinCreateValues {
    entity_id: String,
    entity_type: String,
    project_id: String,
    thread_id: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ChatContextPinDeletePayload {
    pin_id: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ProjectOverviewUpsertPayload {
    owner_id: String,
    values: ProjectOverviewUpsertValues,
}

#[derive(Debug, Deserialize)]
struct ProjectOverviewUpsertValues {
    active_tasks: Vec<String>,
    current_status: String,
    key_risks: Vec<String>,
    next_milestones: Vec<String>,
    open_questions: Vec<String>,
    project_id: String,
    recent_decisions: Vec<String>,
    vision: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ProjectSearchPayload {
    limit: Option<usize>,
    project_id: String,
    query: String,
}

fn now_iso() -> String {
    Utc::now().to_rfc3339_opts(SecondsFormat::Secs, true)
}

fn new_id() -> String {
    Uuid::new_v4().to_string()
}

fn bool_to_int(value: bool) -> i64 {
    if value { 1 } else { 0 }
}

fn int_to_bool(value: i64) -> bool {
    value != 0
}

fn json_text(value: &Value) -> String {
    serde_json::to_string(value).unwrap_or_else(|_| "null".to_string())
}

fn parse_json_text(value: Option<String>, fallback: Value) -> Value {
    value.and_then(|entry| serde_json::from_str(&entry).ok()).unwrap_or(fallback)
}

fn parse_string_array(value: Option<String>) -> Vec<String> {
    match parse_json_text(value, Value::Array(Vec::new())) {
        Value::Array(entries) => entries
            .into_iter()
            .filter_map(|entry| entry.as_str().map(ToOwned::to_owned))
            .collect(),
        _ => Vec::new(),
    }
}

fn normalize_optional_string(value: Option<Option<String>>) -> Option<String> {
    match value {
        Some(Some(entry)) => {
            let trimmed = entry.trim().to_string();
            if trimmed.is_empty() {
                None
            } else {
                Some(trimmed)
            }
        }
        Some(None) => None,
        None => None,
    }
}

fn normalize_task_status(value: &str) -> String {
    let normalized = value.trim().to_lowercase().replace([' ', '-'], "_");
    match normalized.as_str() {
        "done" | "completed" | "complete" | "closed" | "finished" => "done".to_string(),
        "in_progress" | "progress" | "doing" | "active" | "working" => {
            "in_progress".to_string()
        }
        "open" | "todo" | "to_do" | "pending" | "backlog" | "planned" => "open".to_string(),
        _ => "open".to_string(),
    }
}

fn normalize_task_priority(value: &str) -> String {
    match value.trim().to_lowercase().as_str() {
        "high" | "urgent" | "critical" => "high".to_string(),
        "low" | "minor" => "low".to_string(),
        _ => "medium".to_string(),
    }
}

fn default_data_dir() -> PathBuf {
    if let Ok(override_path) = std::env::var("STUDYFLOW_DB_PATH") {
        let trimmed = override_path.trim();
        if !trimmed.is_empty() {
            return PathBuf::from(trimmed);
        }
    }

    let base_dir = if cfg!(target_os = "linux") {
        dirs::data_local_dir()
            .or_else(dirs::data_dir)
            .unwrap_or_else(|| PathBuf::from("."))
    } else {
        dirs::data_dir().unwrap_or_else(|| PathBuf::from("."))
    };

    let legacy_path = base_dir.join("StudyFlow").join("studyflow.db");
    if legacy_path.exists() {
        return legacy_path;
    }
    base_dir.join("InfinityNotes").join("infinitynotes.db")
}

fn ensure_parent_directory(path: &Path) -> AppResult<()> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    }
    Ok(())
}

fn open_connection(path: &Path) -> AppResult<Connection> {
    ensure_parent_directory(path)?;
    let connection = Connection::open(path).map_err(|error| error.to_string())?;
    connection
        .pragma_update(None, "journal_mode", "WAL")
        .map_err(|error| error.to_string())?;
    connection
        .pragma_update(None, "foreign_keys", "ON")
        .map_err(|error| error.to_string())?;
    connection
        .pragma_update(None, "busy_timeout", 5000_i64)
        .map_err(|error| error.to_string())?;
    connection.execute_batch(SCHEMA_SQL).map_err(|error| error.to_string())?;
    Ok(connection)
}

fn with_connection<T, F>(state: &AppState, action: F) -> AppResult<T>
where
    F: FnOnce(&Connection) -> AppResult<T>,
{
    let connection = open_connection(&state.db_path)?;
    action(&connection)
}

fn set_meta(connection: &Connection, key: &str, value: &str) -> AppResult<()> {
    connection
        .execute(
            "INSERT INTO app_meta (key, value) VALUES (?1, ?2)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            params![key, value],
        )
        .map_err(|error| error.to_string())?;
    Ok(())
}

fn get_meta(connection: &Connection, key: &str) -> AppResult<Option<String>> {
    connection
        .query_row(
            "SELECT value FROM app_meta WHERE key = ?1",
            params![key],
            |row| row.get::<_, String>(0),
        )
        .optional()
        .map_err(|error| error.to_string())
}

fn local_env_path(db_path: &Path) -> PathBuf {
    db_path
        .parent()
        .unwrap_or_else(|| Path::new("."))
        .join(".env.local")
}

fn parse_env_file(path: &Path) -> BTreeMap<String, String> {
    let Ok(source) = fs::read_to_string(path) else {
        return BTreeMap::new();
    };

    source
        .lines()
        .filter_map(|line| {
            let trimmed = line.trim();
            if trimmed.is_empty() || trimmed.starts_with('#') {
                return None;
            }

            let separator_index = trimmed.find('=')?;
            let key = trimmed[..separator_index].trim();
            let value = trimmed[separator_index + 1..].trim().trim_matches('"').trim_matches('\'');
            if key.is_empty() {
                return None;
            }

            Some((key.to_string(), value.to_string()))
        })
        .collect()
}

fn write_env_file(path: &Path, entries: &BTreeMap<String, String>) -> AppResult<()> {
    ensure_parent_directory(path)?;
    let mut content = String::from("# infinityNotes local app configuration\n");
    for (key, value) in entries {
        content.push_str(key);
        content.push('=');
        content.push_str(value);
        content.push('\n');
    }

    fs::write(path, content).map_err(|error| error.to_string())
}

fn read_app_config(connection: &Connection, db_path: &Path) -> AppResult<AppConfigRecord> {
    let env_path = local_env_path(db_path);
    let env_entries = parse_env_file(&env_path);

    let orchestrator_url = get_meta(connection, "app_config.orchestrator_url")?
        .or_else(|| env_entries.get("VITE_CANVAS_ORCHESTRATOR_URL").cloned())
        .unwrap_or_else(|| "http://localhost:8787".to_string());
    let gemini_api_key = get_meta(connection, "app_config.gemini_api_key")?
        .or_else(|| env_entries.get("GEMINI_API_KEY").cloned())
        .unwrap_or_default();
    let gemini_model = get_meta(connection, "app_config.gemini_model")?
        .or_else(|| env_entries.get("GEMINI_MODEL").cloned())
        .unwrap_or_else(|| "gemini-2.5-flash-lite".to_string());
    let gemini_min_request_interval_ms = get_meta(connection, "app_config.gemini_min_request_interval_ms")?
        .or_else(|| env_entries.get("GEMINI_MIN_REQUEST_INTERVAL_MS").cloned())
        .and_then(|value| value.parse::<i64>().ok())
        .unwrap_or(12_000);
    let onboarding_seen = get_meta(connection, "app_config.onboarding_seen")?
        .map(|value| matches!(value.trim(), "1" | "true" | "yes"))
        .unwrap_or(false);
    let is_complete = !orchestrator_url.trim().is_empty() && !gemini_api_key.trim().is_empty();

    Ok(AppConfigRecord {
        env_path: env_path.to_string_lossy().into_owned(),
        gemini_api_key,
        gemini_model,
        gemini_min_request_interval_ms,
        is_complete,
        onboarding_seen,
        orchestrator_url,
    })
}

fn update_app_config(
    connection: &Connection,
    db_path: &Path,
    values: AppConfigUpdateValues,
) -> AppResult<AppConfigRecord> {
    let current = read_app_config(connection, db_path)?;
    let orchestrator_url = values
        .orchestrator_url
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
        .unwrap_or(current.orchestrator_url);
    let gemini_api_key = values
        .gemini_api_key
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
        .unwrap_or(current.gemini_api_key);
    let gemini_model = values
        .gemini_model
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
        .unwrap_or(current.gemini_model);
    let gemini_min_request_interval_ms = values
        .gemini_min_request_interval_ms
        .map(|value| value.max(1000))
        .unwrap_or(current.gemini_min_request_interval_ms);
    let onboarding_seen = values.onboarding_seen.unwrap_or(current.onboarding_seen);

    set_meta(connection, "app_config.orchestrator_url", &orchestrator_url)?;
    set_meta(connection, "app_config.gemini_api_key", &gemini_api_key)?;
    set_meta(connection, "app_config.gemini_model", &gemini_model)?;
    set_meta(
        connection,
        "app_config.gemini_min_request_interval_ms",
        &gemini_min_request_interval_ms.to_string(),
    )?;
    set_meta(
        connection,
        "app_config.onboarding_seen",
        if onboarding_seen { "1" } else { "0" },
    )?;

    let env_path = local_env_path(db_path);
    let mut env_entries = BTreeMap::new();
    env_entries.insert(
        "VITE_CANVAS_ORCHESTRATOR_URL".to_string(),
        orchestrator_url.clone(),
    );
    env_entries.insert("GEMINI_API_KEY".to_string(), gemini_api_key.clone());
    env_entries.insert("GEMINI_MODEL".to_string(), gemini_model.clone());
    env_entries.insert(
        "GEMINI_MIN_REQUEST_INTERVAL_MS".to_string(),
        gemini_min_request_interval_ms.to_string(),
    );
    write_env_file(&env_path, &env_entries)?;

    read_app_config(connection, db_path)
}

fn first_profile_id(connection: &Connection) -> AppResult<Option<String>> {
    connection
        .query_row(
            "SELECT id FROM profiles ORDER BY created_at ASC LIMIT 1",
            [],
            |row| row.get::<_, String>(0),
        )
        .optional()
        .map_err(|error| error.to_string())
}

fn serialize<T: Serialize>(value: T) -> AppResult<Value> {
    serde_json::to_value(value).map_err(|error| error.to_string())
}

fn payload_required<T>(payload: Option<Value>) -> AppResult<T>
where
    T: for<'de> Deserialize<'de>,
{
    serde_json::from_value(payload.unwrap_or(Value::Null)).map_err(|error| error.to_string())
}

fn map_note(row: &rusqlite::Row<'_>) -> rusqlite::Result<NoteRecord> {
    Ok(NoteRecord {
        content: row.get(5)?,
        created_at: row.get(8)?,
        folder_id: row.get(3)?,
        id: row.get(0)?,
        is_pinned: int_to_bool(row.get::<_, i64>(7)?),
        owner_id: row.get(1)?,
        project_id: row.get(2)?,
        tags: parse_string_array(row.get(6)?),
        title: row.get(4)?,
        updated_at: row.get(9)?,
    })
}

fn map_task(row: &rusqlite::Row<'_>) -> rusqlite::Result<TaskRecord> {
    Ok(TaskRecord {
        completed_at: row.get(10)?,
        created_at: row.get(11)?,
        description: row.get(5)?,
        due_date: row.get(6)?,
        folder_id: row.get(3)?,
        id: row.get(0)?,
        owner_id: row.get(1)?,
        points_awarded: int_to_bool(row.get::<_, i64>(9)?),
        priority: row.get(7)?,
        project_id: row.get(2)?,
        status: row.get(8)?,
        title: row.get(4)?,
        updated_at: row.get(12)?,
    })
}

fn get_profile(connection: &Connection, profile_id: &str) -> AppResult<Option<ProfileRecord>> {
    connection
        .query_row(
            "SELECT id, email, username, display_name, avatar_seed, points_balance, current_streak, longest_streak, active_theme, created_at, updated_at
             FROM profiles
             WHERE id = ?1",
            params![profile_id],
            |row| {
                Ok(ProfileRecord {
                    active_theme: row.get(8)?,
                    avatar_seed: row.get(4)?,
                    created_at: row.get(9)?,
                    current_streak: row.get(6)?,
                    display_name: row.get(3)?,
                    email: row.get(1)?,
                    id: row.get(0)?,
                    longest_streak: row.get(7)?,
                    points_balance: row.get(5)?,
                    updated_at: row.get(10)?,
                    username: row.get(2)?,
                })
            },
        )
        .optional()
        .map_err(|error| error.to_string())
}

fn profile_to_local_user(profile: &ProfileRecord) -> LocalAuthUser {
    LocalAuthUser {
        email: profile.email.clone(),
        id: profile.id.clone(),
        user_metadata: LocalUserMetadata {
            display_name: profile.display_name.clone(),
            username: profile.username.clone(),
        },
    }
}

fn insert_local_profile(connection: &Connection, profile_id: &str) -> AppResult<()> {
    let now = now_iso();
    connection
        .execute(
            "INSERT OR IGNORE INTO profiles (
               id, email, username, display_name, avatar_seed, points_balance, current_streak, longest_streak,
               active_theme, theme_mode, accent_color, created_at, updated_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, 0, 0, 0, 'default', 'system', '#4f8cff', ?6, ?6)",
            params![
                profile_id,
                LOCAL_EMAIL,
                "local",
                "Local User",
                "infinitynotes-local",
                now
            ],
        )
        .map_err(|error| error.to_string())?;
    Ok(())
}

fn get_active_profile_id(connection: &Connection) -> AppResult<String> {
    if let Some(active_profile_id) = get_meta(connection, "active_profile_id")? {
        if get_profile(connection, &active_profile_id)?.is_some() {
            return Ok(active_profile_id);
        }
    }

    if let Some(existing_profile_id) = first_profile_id(connection)? {
        set_meta(connection, "active_profile_id", &existing_profile_id)?;
        return Ok(existing_profile_id);
    }

    insert_local_profile(connection, LOCAL_PROFILE_ID)?;
    set_meta(connection, "active_profile_id", LOCAL_PROFILE_ID)?;
    Ok(LOCAL_PROFILE_ID.to_string())
}

fn get_workspace(connection: &Connection, workspace_id: &str) -> AppResult<Option<WorkspaceRecord>> {
    connection
        .query_row(
            "SELECT id, owner_id, title, is_default, created_at, updated_at
             FROM workspaces
             WHERE id = ?1",
            params![workspace_id],
            |row| {
                Ok(WorkspaceRecord {
                    created_at: row.get(4)?,
                    id: row.get(0)?,
                    is_default: int_to_bool(row.get::<_, i64>(3)?),
                    owner_id: row.get(1)?,
                    title: row.get(2)?,
                    updated_at: row.get(5)?,
                })
            },
        )
        .optional()
        .map_err(|error| error.to_string())
}

fn ensure_workspace_project_state(
    connection: &Connection,
    workspace_id: &str,
    owner_id: &str,
) -> AppResult<()> {
    let now = now_iso();
    connection
        .execute(
            "INSERT OR IGNORE INTO project_overviews (
               project_id, owner_id, vision, current_status, next_milestones, key_risks, open_questions,
               recent_decisions, active_tasks, created_at, updated_at
             ) VALUES (?1, ?2, '', '', '[]', '[]', '[]', '[]', '[]', ?3, ?3)",
            params![workspace_id, owner_id, now],
        )
        .map_err(|error| error.to_string())?;

    let existing_general_thread: Option<String> = connection
        .query_row(
            "SELECT id FROM chat_threads
             WHERE project_id = ?1 AND owner_id = ?2 AND title = ?3
             LIMIT 1",
            params![workspace_id, owner_id, GENERAL_THREAD_TITLE],
            |row| row.get(0),
        )
        .optional()
        .map_err(|error| error.to_string())?;

    if existing_general_thread.is_none() {
        connection
            .execute(
                "INSERT INTO chat_threads (id, project_id, owner_id, title, summary, last_active_at, archived_at, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, '', ?5, NULL, ?5, ?5)",
                params![new_id(), workspace_id, owner_id, GENERAL_THREAD_TITLE, now],
            )
            .map_err(|error| error.to_string())?;
    }

    Ok(())
}

fn create_workspace(
    connection: &Connection,
    owner_id: &str,
    values: WorkspaceCreateValues,
) -> AppResult<WorkspaceRecord> {
    let now = now_iso();
    if values.is_default {
        connection
            .execute(
                "UPDATE workspaces SET is_default = 0, updated_at = ?2 WHERE owner_id = ?1",
                params![owner_id, now],
            )
            .map_err(|error| error.to_string())?;
    }

    let workspace_id = new_id();
    connection
        .execute(
            "INSERT INTO workspaces (id, owner_id, title, is_default, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?5)",
            params![workspace_id, owner_id, values.title.trim(), bool_to_int(values.is_default), now],
        )
        .map_err(|error| error.to_string())?;

    ensure_workspace_project_state(connection, &workspace_id, owner_id)?;

    get_workspace(connection, &workspace_id)?
        .ok_or_else(|| "Workspace konnte nicht erstellt werden.".to_string())
}

fn ensure_default_workspace(connection: &Connection, owner_id: &str) -> AppResult<WorkspaceRecord> {
    if let Some(workspace) = connection
        .query_row(
            "SELECT id, owner_id, title, is_default, created_at, updated_at
             FROM workspaces
             WHERE owner_id = ?1 AND is_default = 1
             ORDER BY created_at ASC
             LIMIT 1",
            params![owner_id],
            |row| {
                Ok(WorkspaceRecord {
                    created_at: row.get(4)?,
                    id: row.get(0)?,
                    is_default: int_to_bool(row.get::<_, i64>(3)?),
                    owner_id: row.get(1)?,
                    title: row.get(2)?,
                    updated_at: row.get(5)?,
                })
            },
        )
        .optional()
        .map_err(|error| error.to_string())?
    {
        ensure_workspace_project_state(connection, &workspace.id, owner_id)?;
        return Ok(workspace);
    }

    if let Some(existing_workspace_id) = connection
        .query_row(
            "SELECT id FROM workspaces WHERE owner_id = ?1 ORDER BY created_at ASC LIMIT 1",
            params![owner_id],
            |row| row.get::<_, String>(0),
        )
        .optional()
        .map_err(|error| error.to_string())?
    {
        let now = now_iso();
        connection
            .execute(
                "UPDATE workspaces SET is_default = 1, updated_at = ?2 WHERE id = ?1",
                params![existing_workspace_id, now],
            )
            .map_err(|error| error.to_string())?;

        let workspace = get_workspace(connection, &existing_workspace_id)?
            .ok_or_else(|| "Workspace konnte nicht geladen werden.".to_string())?;
        ensure_workspace_project_state(connection, &workspace.id, owner_id)?;
        return Ok(workspace);
    }

    create_workspace(
        connection,
        owner_id,
        WorkspaceCreateValues {
            is_default: true,
            title: DEFAULT_WORKSPACE_TITLE.to_string(),
        },
    )
}

fn delete_workspace(connection: &Connection, workspace_id: &str) -> AppResult<WorkspaceRecord> {
    let workspace = get_workspace(connection, workspace_id)?
        .ok_or_else(|| "Workspace could not be loaded.".to_string())?;
    let owner_id = workspace.owner_id.clone();

    connection
        .execute_batch("BEGIN IMMEDIATE TRANSACTION")
        .map_err(|error| error.to_string())?;

    let delete_result: AppResult<()> = (|| {
        connection
            .execute(
                "DELETE FROM migration_warnings
                 WHERE entity_id = ?1
                    OR entity_id IN (
                      SELECT id FROM folders WHERE project_id = ?1
                      UNION
                      SELECT id FROM notes WHERE project_id = ?1
                      UNION
                      SELECT id FROM tasks WHERE project_id = ?1
                      UNION
                      SELECT id FROM canvas_items WHERE workspace_id = ?1
                      UNION
                      SELECT id FROM chat_threads WHERE project_id = ?1
                      UNION
                      SELECT id FROM chat_messages WHERE project_id = ?1
                      UNION
                      SELECT id FROM project_memories WHERE project_id = ?1
                    )",
                params![workspace_id],
            )
            .map_err(|error| error.to_string())?;

        connection
            .execute(
                "DELETE FROM chat_messages_fts WHERE project_id = ?1",
                params![workspace_id],
            )
            .map_err(|error| error.to_string())?;
        connection
            .execute(
                "DELETE FROM project_memories_fts WHERE project_id = ?1",
                params![workspace_id],
            )
            .map_err(|error| error.to_string())?;
        connection
            .execute(
                "DELETE FROM notes_fts WHERE project_id = ?1",
                params![workspace_id],
            )
            .map_err(|error| error.to_string())?;
        connection
            .execute(
                "DELETE FROM tasks_fts WHERE project_id = ?1",
                params![workspace_id],
            )
            .map_err(|error| error.to_string())?;

        connection
            .execute(
                "DELETE FROM point_events
                 WHERE source_id IN (
                   SELECT id FROM notes WHERE project_id = ?1
                   UNION
                   SELECT id FROM tasks WHERE project_id = ?1
                 )",
                params![workspace_id],
            )
            .map_err(|error| error.to_string())?;

        connection
            .execute(
                "DELETE FROM chat_context_pins WHERE project_id = ?1",
                params![workspace_id],
            )
            .map_err(|error| error.to_string())?;
        connection
            .execute(
                "DELETE FROM chat_messages WHERE project_id = ?1",
                params![workspace_id],
            )
            .map_err(|error| error.to_string())?;
        connection
            .execute(
                "DELETE FROM project_memories WHERE project_id = ?1",
                params![workspace_id],
            )
            .map_err(|error| error.to_string())?;
        connection
            .execute(
                "DELETE FROM chat_threads WHERE project_id = ?1",
                params![workspace_id],
            )
            .map_err(|error| error.to_string())?;
        connection
            .execute(
                "DELETE FROM project_overviews WHERE project_id = ?1",
                params![workspace_id],
            )
            .map_err(|error| error.to_string())?;
        connection
            .execute(
                "DELETE FROM prompts WHERE workspace_id = ?1",
                params![workspace_id],
            )
            .map_err(|error| error.to_string())?;
        connection
            .execute(
                "DELETE FROM canvas_connections WHERE workspace_id = ?1",
                params![workspace_id],
            )
            .map_err(|error| error.to_string())?;
        connection
            .execute(
                "DELETE FROM canvas_items WHERE workspace_id = ?1",
                params![workspace_id],
            )
            .map_err(|error| error.to_string())?;
        connection
            .execute(
                "DELETE FROM tasks WHERE project_id = ?1",
                params![workspace_id],
            )
            .map_err(|error| error.to_string())?;
        connection
            .execute(
                "DELETE FROM notes WHERE project_id = ?1",
                params![workspace_id],
            )
            .map_err(|error| error.to_string())?;
        connection
            .execute(
                "DELETE FROM folders WHERE project_id = ?1",
                params![workspace_id],
            )
            .map_err(|error| error.to_string())?;
        connection
            .execute(
                "DELETE FROM workspaces WHERE id = ?1",
                params![workspace_id],
            )
            .map_err(|error| error.to_string())?;

        Ok(())
    })();

    if let Err(error) = delete_result {
        let _ = connection.execute_batch("ROLLBACK");
        return Err(error);
    }

    connection
        .execute_batch("COMMIT")
        .map_err(|error| error.to_string())?;

    ensure_default_workspace(connection, &owner_id)
}

fn seed_default_folders(connection: &Connection, owner_id: &str, project_id: &str) -> AppResult<()> {
    let count: i64 = connection
        .query_row(
            "SELECT COUNT(*) FROM folders WHERE owner_id = ?1 AND project_id = ?2",
            params![owner_id, project_id],
            |row| row.get(0),
        )
        .map_err(|error| error.to_string())?;

    if count > 0 {
        return Ok(());
    }

    let now = now_iso();
    for (title, color) in DEFAULT_FOLDER_SPECS {
        connection
            .execute(
                "INSERT INTO folders (id, owner_id, project_id, title, color, parent_id, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, NULL, ?6, ?6)",
                params![new_id(), owner_id, project_id, title, color, now],
            )
            .map_err(|error| error.to_string())?;
    }

    Ok(())
}

fn normalize_default_folders(connection: &Connection, owner_id: &str, project_id: &str) -> AppResult<()> {
    let legacy_title_pairs = [
        ("Allgemein", "General"),
        ("Schule / Studium", "School / Study"),
        ("Privat", "Personal"),
    ];

    for (legacy_title, english_title) in legacy_title_pairs {
        let existing_english_folder_id: Option<String> = connection
            .query_row(
                "SELECT id FROM folders
                 WHERE owner_id = ?1 AND project_id = ?2 AND title = ?3
                 LIMIT 1",
                params![owner_id, project_id, english_title],
                |row| row.get(0),
            )
            .optional()
            .map_err(|error| error.to_string())?;

        if existing_english_folder_id.is_some() {
            continue;
        }

        connection
            .execute(
                "UPDATE folders
                 SET title = ?4, updated_at = ?5
                 WHERE owner_id = ?1 AND project_id = ?2 AND title = ?3",
                params![owner_id, project_id, legacy_title, english_title, now_iso()],
            )
            .map_err(|error| error.to_string())?;
    }

    Ok(())
}

fn ensure_bootstrap(connection: &Connection) -> AppResult<BootstrapSessionResponse> {
    let active_profile_id = get_active_profile_id(connection)?;
    let default_workspace = ensure_default_workspace(connection, &active_profile_id)?;
    seed_default_folders(connection, &active_profile_id, &default_workspace.id)?;
    normalize_default_folders(connection, &active_profile_id, &default_workspace.id)?;

    let profile = get_profile(connection, &active_profile_id)?
        .ok_or_else(|| "Lokales Profil konnte nicht geladen werden.".to_string())?;

    Ok(BootstrapSessionResponse {
        session: LocalSession {
            profile_id: active_profile_id,
            started_at: now_iso(),
        },
        user: profile_to_local_user(&profile),
    })
}

fn get_folder(connection: &Connection, folder_id: &str) -> AppResult<Option<FolderRecord>> {
    connection
        .query_row(
            "SELECT id, owner_id, project_id, title, color, parent_id, created_at, updated_at
             FROM folders WHERE id = ?1",
            params![folder_id],
            |row| {
                Ok(FolderRecord {
                    color: row.get(4)?,
                    created_at: row.get(6)?,
                    id: row.get(0)?,
                    owner_id: row.get(1)?,
                    parent_id: row.get(5)?,
                    project_id: row.get(2)?,
                    title: row.get(3)?,
                    updated_at: row.get(7)?,
                })
            },
        )
        .optional()
        .map_err(|error| error.to_string())
}

fn get_note(connection: &Connection, note_id: &str, project_id: Option<&str>) -> AppResult<Option<NoteRecord>> {
    let sql = if project_id.is_some() {
        "SELECT id, owner_id, project_id, folder_id, title, content, tags, is_pinned, created_at, updated_at
         FROM notes WHERE id = ?1 AND project_id = ?2"
    } else {
        "SELECT id, owner_id, project_id, folder_id, title, content, tags, is_pinned, created_at, updated_at
         FROM notes WHERE id = ?1"
    };

    let record = if let Some(project_id) = project_id {
        connection
            .query_row(sql, params![note_id, project_id], map_note)
            .optional()
            .map_err(|error| error.to_string())?
    } else {
        connection
            .query_row(sql, params![note_id], map_note)
            .optional()
            .map_err(|error| error.to_string())?
    };

    Ok(record)
}

fn get_task(connection: &Connection, task_id: &str) -> AppResult<Option<TaskRecord>> {
    connection
        .query_row(
            "SELECT id, owner_id, project_id, folder_id, title, description, due_date, priority, status, points_awarded, completed_at, created_at, updated_at
             FROM tasks WHERE id = ?1",
            params![task_id],
            map_task,
        )
        .optional()
        .map_err(|error| error.to_string())
}

fn get_canvas_item(connection: &Connection, item_id: &str) -> AppResult<Option<CanvasItemRecord>> {
    connection
        .query_row(
            "SELECT id, workspace_id, owner_id, type, title, content, position_x, position_y, width, height, meta, created_at, updated_at
             FROM canvas_items WHERE id = ?1",
            params![item_id],
            |row| {
                Ok(CanvasItemRecord {
                    content: row.get(5)?,
                    created_at: row.get(11)?,
                    height: row.get(9)?,
                    id: row.get(0)?,
                    meta: parse_json_text(row.get(10)?, json!({})),
                    owner_id: row.get(2)?,
                    position_x: row.get(6)?,
                    position_y: row.get(7)?,
                    title: row.get(4)?,
                    r#type: row.get(3)?,
                    updated_at: row.get(12)?,
                    width: row.get(8)?,
                    workspace_id: row.get(1)?,
                })
            },
        )
        .optional()
        .map_err(|error| error.to_string())
}

fn get_prompt(connection: &Connection, prompt_id: &str) -> AppResult<Option<PromptRecord>> {
    connection
        .query_row(
            "SELECT id, workspace_id, user_id, prompt_text, target_item_ids, created_at
             FROM prompts WHERE id = ?1",
            params![prompt_id],
            |row| {
                Ok(PromptRecord {
                    created_at: row.get(5)?,
                    id: row.get(0)?,
                    prompt_text: row.get(3)?,
                    target_item_ids: parse_json_text(row.get(4)?, json!([])),
                    user_id: row.get(2)?,
                    workspace_id: row.get(1)?,
                })
            },
        )
        .optional()
        .map_err(|error| error.to_string())
}

fn get_canvas_connection(connection: &Connection, connection_id: &str) -> AppResult<Option<CanvasConnectionRecord>> {
    connection
        .query_row(
            "SELECT id, workspace_id, owner_id, source_item_id, target_item_id, label, created_at, updated_at
             FROM canvas_connections WHERE id = ?1",
            params![connection_id],
            |row| {
                Ok(CanvasConnectionRecord {
                    created_at: row.get(6)?,
                    id: row.get(0)?,
                    label: row.get(5)?,
                    owner_id: row.get(2)?,
                    source_item_id: row.get(3)?,
                    target_item_id: row.get(4)?,
                    updated_at: row.get(7)?,
                    workspace_id: row.get(1)?,
                })
            },
        )
        .optional()
        .map_err(|error| error.to_string())
}

fn get_chat_thread(connection: &Connection, thread_id: &str) -> AppResult<Option<ChatThreadRecord>> {
    connection
        .query_row(
            "SELECT id, project_id, owner_id, title, summary, last_active_at, archived_at, created_at, updated_at
             FROM chat_threads WHERE id = ?1",
            params![thread_id],
            |row| {
                Ok(ChatThreadRecord {
                    archived_at: row.get(6)?,
                    created_at: row.get(7)?,
                    id: row.get(0)?,
                    last_active_at: row.get(5)?,
                    owner_id: row.get(2)?,
                    project_id: row.get(1)?,
                    summary: row.get(4)?,
                    title: row.get(3)?,
                    updated_at: row.get(8)?,
                })
            },
        )
        .optional()
        .map_err(|error| error.to_string())
}

fn get_chat_message(connection: &Connection, message_id: &str) -> AppResult<Option<ChatMessageRecord>> {
    connection
        .query_row(
            "SELECT id, thread_id, project_id, owner_id, role, content, tool_calls, tool_results, created_at
             FROM chat_messages WHERE id = ?1",
            params![message_id],
            |row| {
                Ok(ChatMessageRecord {
                    content: row.get(5)?,
                    created_at: row.get(8)?,
                    id: row.get(0)?,
                    owner_id: row.get(3)?,
                    project_id: row.get(2)?,
                    role: row.get(4)?,
                    thread_id: row.get(1)?,
                    tool_calls: parse_json_text(row.get(6)?, json!([])),
                    tool_results: parse_json_text(row.get(7)?, json!([])),
                })
            },
        )
        .optional()
        .map_err(|error| error.to_string())
}

fn get_chat_pin(connection: &Connection, pin_id: &str) -> AppResult<Option<ChatContextPinRecord>> {
    connection
        .query_row(
            "SELECT id, thread_id, project_id, owner_id, entity_type, entity_id, created_at
             FROM chat_context_pins WHERE id = ?1",
            params![pin_id],
            |row| {
                Ok(ChatContextPinRecord {
                    created_at: row.get(6)?,
                    entity_id: row.get(5)?,
                    entity_type: row.get(4)?,
                    id: row.get(0)?,
                    owner_id: row.get(3)?,
                    project_id: row.get(2)?,
                    thread_id: row.get(1)?,
                })
            },
        )
        .optional()
        .map_err(|error| error.to_string())
}

fn get_project_overview(connection: &Connection, project_id: &str) -> AppResult<Option<ProjectOverviewRecord>> {
    connection
        .query_row(
            "SELECT project_id, owner_id, vision, current_status, next_milestones, key_risks, open_questions, recent_decisions, active_tasks, created_at, updated_at
             FROM project_overviews WHERE project_id = ?1",
            params![project_id],
            |row| {
                Ok(ProjectOverviewRecord {
                    active_tasks: parse_string_array(row.get(8)?),
                    created_at: row.get(9)?,
                    current_status: row.get(3)?,
                    key_risks: parse_string_array(row.get(5)?),
                    next_milestones: parse_string_array(row.get(4)?),
                    open_questions: parse_string_array(row.get(6)?),
                    owner_id: row.get(1)?,
                    project_id: row.get(0)?,
                    recent_decisions: parse_string_array(row.get(7)?),
                    updated_at: row.get(10)?,
                    vision: row.get(2)?,
                })
            },
        )
        .optional()
        .map_err(|error| error.to_string())
}

fn ensure_folder_title_available(
    connection: &Connection,
    owner_id: &str,
    project_id: &str,
    title: &str,
    ignore_folder_id: Option<&str>,
) -> AppResult<()> {
    let normalized_title = title.trim().to_lowercase();
    let existing = if let Some(folder_id) = ignore_folder_id {
        connection
            .query_row(
                "SELECT id FROM folders
                 WHERE owner_id = ?1 AND project_id = ?2 AND lower(title) = ?3 AND id <> ?4
                 LIMIT 1",
                params![owner_id, project_id, normalized_title, folder_id],
                |row| row.get::<_, String>(0),
            )
            .optional()
            .map_err(|error| error.to_string())?
    } else {
        connection
            .query_row(
                "SELECT id FROM folders
                 WHERE owner_id = ?1 AND project_id = ?2 AND lower(title) = ?3
                 LIMIT 1",
                params![owner_id, project_id, normalized_title],
                |row| row.get::<_, String>(0),
            )
            .optional()
            .map_err(|error| error.to_string())?
    };

    if existing.is_some() {
        return Err(
            "duplicate key value violates unique constraint \"folders_owner_project_title_unique\""
                .to_string(),
        );
    }

    Ok(())
}

fn ensure_note_pin_limit(
    connection: &Connection,
    owner_id: &str,
    folder_id: &str,
    ignore_note_id: Option<&str>,
) -> AppResult<()> {
    let count: i64 = if let Some(note_id) = ignore_note_id {
        connection
            .query_row(
                "SELECT COUNT(*) FROM notes
                 WHERE owner_id = ?1 AND folder_id = ?2 AND is_pinned = 1 AND id <> ?3",
                params![owner_id, folder_id, note_id],
                |row| row.get(0),
            )
            .map_err(|error| error.to_string())?
    } else {
        connection
            .query_row(
                "SELECT COUNT(*) FROM notes
                 WHERE owner_id = ?1 AND folder_id = ?2 AND is_pinned = 1",
                params![owner_id, folder_id],
                |row| row.get(0),
            )
            .map_err(|error| error.to_string())?
    };

    if count >= 3 {
        return Err("A folder can contain at most 3 pinned notes".to_string());
    }

    Ok(())
}

fn increment_profile_points(connection: &Connection, user_id: &str, amount: i64) -> AppResult<()> {
    connection
        .execute(
            "UPDATE profiles
             SET points_balance = points_balance + ?2, updated_at = ?3
             WHERE id = ?1",
            params![user_id, amount, now_iso()],
        )
        .map_err(|error| error.to_string())?;
    Ok(())
}

fn insert_point_event_if_absent(
    connection: &Connection,
    user_id: &str,
    source_type: &str,
    source_id: Option<&str>,
    source_day: Option<&str>,
    points: i64,
) -> AppResult<bool> {
    let inserted = if let Some(entity_id) = source_id {
        connection
            .execute(
                "INSERT OR IGNORE INTO point_events (id, user_id, source_type, source_id, source_day, points, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                params![new_id(), user_id, source_type, entity_id, source_day, points, now_iso()],
            )
            .map_err(|error| error.to_string())?
    } else {
        connection
            .execute(
                "INSERT OR IGNORE INTO point_events (id, user_id, source_type, source_id, source_day, points, created_at)
                 VALUES (?1, ?2, ?3, NULL, ?4, ?5, ?6)",
                params![new_id(), user_id, source_type, source_day, points, now_iso()],
            )
            .map_err(|error| error.to_string())?
    };

    Ok(inserted > 0)
}

fn award_note_points(connection: &Connection, note: &NoteRecord) -> AppResult<()> {
    if insert_point_event_if_absent(
        connection,
        &note.owner_id,
        "note_created",
        Some(&note.id),
        None,
        2,
    )? {
        increment_profile_points(connection, &note.owner_id, 2)?;
    }
    Ok(())
}

fn completion_day(timestamp: &str) -> String {
    timestamp.split('T').next().unwrap_or(timestamp).to_string()
}

fn apply_task_completion_rewards(connection: &Connection, task: &TaskRecord) -> AppResult<()> {
    if task.status != "done" || task.points_awarded {
        return Ok(());
    }

    let completion_at = task.completed_at.clone().unwrap_or_else(now_iso);
    let completion_day_value = completion_day(&completion_at);

    if insert_point_event_if_absent(
        connection,
        &task.owner_id,
        "task_completed",
        Some(&task.id),
        None,
        10,
    )? {
        increment_profile_points(connection, &task.owner_id, 10)?;
    }

    if insert_point_event_if_absent(
        connection,
        &task.owner_id,
        "daily_first_task_bonus",
        None,
        Some(&completion_day_value),
        5,
    )? {
        let (current_streak, longest_streak): (i64, i64) = connection
            .query_row(
                "SELECT current_streak, longest_streak FROM profiles WHERE id = ?1",
                params![task.owner_id],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .map_err(|error| error.to_string())?;

        let last_completed_day: Option<String> = connection
            .query_row(
                "SELECT source_day
                 FROM point_events
                 WHERE user_id = ?1
                   AND source_type = 'daily_first_task_bonus'
                   AND source_day < ?2
                 ORDER BY source_day DESC
                 LIMIT 1",
                params![task.owner_id, completion_day_value],
                |row| row.get(0),
            )
            .optional()
            .map_err(|error| error.to_string())?;

        let new_streak = if let Some(previous_day) = last_completed_day {
            if let Ok(previous_date) = chrono::NaiveDate::parse_from_str(&previous_day, "%Y-%m-%d") {
                if previous_date
                    .succ_opt()
                    .map(|next| next.to_string())
                    == Some(completion_day_value.clone())
                {
                    current_streak + 1
                } else {
                    1
                }
            } else {
                1
            }
        } else {
            1
        };

        connection
            .execute(
                "UPDATE profiles
                 SET current_streak = ?2,
                     longest_streak = ?3,
                     points_balance = points_balance + 5,
                     updated_at = ?4
                 WHERE id = ?1",
                params![
                    task.owner_id,
                    new_streak,
                    longest_streak.max(new_streak),
                    now_iso()
                ],
            )
            .map_err(|error| error.to_string())?;
    }

    connection
        .execute(
            "UPDATE tasks SET points_awarded = 1, updated_at = ?2 WHERE id = ?1",
            params![task.id, now_iso()],
        )
        .map_err(|error| error.to_string())?;
    Ok(())
}

fn refresh_note_fts(connection: &Connection, note_id: &str) -> AppResult<()> {
    connection
        .execute("DELETE FROM notes_fts WHERE entity_id = ?1", params![note_id])
        .map_err(|error| error.to_string())?;
    connection
        .execute(
            "INSERT INTO notes_fts (entity_id, project_id, title, content)
             SELECT id, project_id, title, content FROM notes WHERE id = ?1",
            params![note_id],
        )
        .map_err(|error| error.to_string())?;
    Ok(())
}

fn delete_note_fts(connection: &Connection, note_id: &str) -> AppResult<()> {
    connection
        .execute("DELETE FROM notes_fts WHERE entity_id = ?1", params![note_id])
        .map_err(|error| error.to_string())?;
    Ok(())
}

fn refresh_task_fts(connection: &Connection, task_id: &str) -> AppResult<()> {
    connection
        .execute("DELETE FROM tasks_fts WHERE entity_id = ?1", params![task_id])
        .map_err(|error| error.to_string())?;
    connection
        .execute(
            "INSERT INTO tasks_fts (entity_id, project_id, title, description)
             SELECT id, project_id, title, coalesce(description, '') FROM tasks WHERE id = ?1",
            params![task_id],
        )
        .map_err(|error| error.to_string())?;
    Ok(())
}

fn delete_task_fts(connection: &Connection, task_id: &str) -> AppResult<()> {
    connection
        .execute("DELETE FROM tasks_fts WHERE entity_id = ?1", params![task_id])
        .map_err(|error| error.to_string())?;
    Ok(())
}

fn refresh_chat_messages_fts_for_thread(connection: &Connection, thread_id: &str) -> AppResult<()> {
    connection
        .execute(
            "DELETE FROM chat_messages_fts WHERE entity_id IN (
               SELECT id FROM chat_messages WHERE thread_id = ?1
             )",
            params![thread_id],
        )
        .map_err(|error| error.to_string())?;
    connection
        .execute(
            "INSERT INTO chat_messages_fts (entity_id, project_id, thread_title, content)
             SELECT cm.id, cm.project_id, ct.title, cm.content
             FROM chat_messages cm
             JOIN chat_threads ct ON ct.id = cm.thread_id
             WHERE cm.thread_id = ?1",
            params![thread_id],
        )
        .map_err(|error| error.to_string())?;
    Ok(())
}

fn rebuild_all_fts(connection: &Connection) -> AppResult<()> {
    connection
        .execute("DELETE FROM notes_fts", [])
        .map_err(|error| error.to_string())?;
    connection
        .execute("DELETE FROM tasks_fts", [])
        .map_err(|error| error.to_string())?;
    connection
        .execute("DELETE FROM project_memories_fts", [])
        .map_err(|error| error.to_string())?;
    connection
        .execute("DELETE FROM chat_messages_fts", [])
        .map_err(|error| error.to_string())?;
    connection
        .execute(
            "INSERT INTO notes_fts (entity_id, project_id, title, content)
             SELECT id, project_id, title, content FROM notes",
            [],
        )
        .map_err(|error| error.to_string())?;
    connection
        .execute(
            "INSERT INTO tasks_fts (entity_id, project_id, title, description)
             SELECT id, project_id, title, coalesce(description, '') FROM tasks",
            [],
        )
        .map_err(|error| error.to_string())?;
    connection
        .execute(
            "INSERT INTO project_memories_fts (entity_id, project_id, kind, content)
             SELECT id, project_id, kind, content FROM project_memories",
            [],
        )
        .map_err(|error| error.to_string())?;
    connection
        .execute(
            "INSERT INTO chat_messages_fts (entity_id, project_id, thread_title, content)
             SELECT cm.id, cm.project_id, ct.title, cm.content
             FROM chat_messages cm
             JOIN chat_threads ct ON ct.id = cm.thread_id",
            [],
        )
        .map_err(|error| error.to_string())?;
    Ok(())
}

fn local_db_execute_inner(connection: &Connection, action: &str, payload: Option<Value>) -> AppResult<Value> {
    match action {
        "appConfig.get" => {
            serialize(read_app_config(connection, &default_data_dir())?)
        }
        "appConfig.update" => {
            #[derive(Debug, Deserialize)]
            #[serde(rename_all = "camelCase")]
            struct Payload {
                values: AppConfigUpdateValues,
            }
            let payload: Payload = payload_required(payload)?;
            serialize(update_app_config(connection, &default_data_dir(), payload.values)?)
        }
        "profile.getOrCreate" => {
            let bootstrap = ensure_bootstrap(connection)?;
            let profile = get_profile(connection, &bootstrap.user.id)?
                .ok_or_else(|| "Profil konnte nicht geladen werden.".to_string())?;
            serialize(profile)
        }
        "profile.update" => {
            #[derive(Debug, Deserialize)]
            #[serde(rename_all = "camelCase")]
            struct Payload {
                user_id: String,
                values: ProfileUpdateValues,
            }
            let payload: Payload = payload_required(payload)?;
            let current = get_profile(connection, &payload.user_id)?
                .ok_or_else(|| "Profil konnte nicht geladen werden.".to_string())?;
            let next_display_name = match payload.values.display_name {
                Some(value) => normalize_optional_string(Some(value)),
                None => current.display_name.clone(),
            };
            let next_username = match payload.values.username {
                Some(value) => normalize_optional_string(Some(value)),
                None => current.username.clone(),
            };
            let next_active_theme = payload.values.active_theme.unwrap_or(current.active_theme);
            connection
                .execute(
                    "UPDATE profiles
                     SET display_name = ?2, username = ?3, active_theme = ?4, updated_at = ?5
                     WHERE id = ?1",
                    params![
                        payload.user_id,
                        next_display_name,
                        next_username,
                        next_active_theme,
                        now_iso()
                    ],
                )
                .map_err(|error| error.to_string())?;
            serialize(
                get_profile(connection, &payload.user_id)?
                    .ok_or_else(|| "Profil konnte nicht gespeichert werden.".to_string())?,
            )
        }
        "folders.list" => {
            let payload: ProjectPayload = payload_required(payload)?;
            let active_profile_id = get_active_profile_id(connection)?;
            let mut statement = connection
                .prepare(
                    "SELECT id, owner_id, project_id, title, color, parent_id, created_at, updated_at
                     FROM folders
                     WHERE owner_id = ?1 AND project_id = ?2
                     ORDER BY created_at ASC",
                )
                .map_err(|error| error.to_string())?;
            let rows = statement
                .query_map(params![active_profile_id, payload.project_id], |row| {
                    Ok(FolderRecord {
                        color: row.get(4)?,
                        created_at: row.get(6)?,
                        id: row.get(0)?,
                        owner_id: row.get(1)?,
                        parent_id: row.get(5)?,
                        project_id: row.get(2)?,
                        title: row.get(3)?,
                        updated_at: row.get(7)?,
                    })
                })
                .map_err(|error| error.to_string())?;
            let folders = rows
                .collect::<rusqlite::Result<Vec<_>>>()
                .map_err(|error| error.to_string())?;
            serialize(folders)
        }
        "folders.create" => {
            let payload: FolderCreatePayload = payload_required(payload)?;
            ensure_folder_title_available(
                connection,
                &payload.user_id,
                &payload.values.project_id,
                &payload.values.title,
                None,
            )?;
            let folder_id = new_id();
            let now = now_iso();
            connection
                .execute(
                    "INSERT INTO folders (id, owner_id, project_id, title, color, parent_id, created_at, updated_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7)",
                    params![
                        folder_id,
                        payload.user_id,
                        payload.values.project_id,
                        payload.values.title.trim(),
                        payload.values.color,
                        payload.values.parent_id,
                        now
                    ],
                )
                .map_err(|error| error.to_string())?;
            serialize(
                get_folder(connection, &folder_id)?
                    .ok_or_else(|| "Ordner konnte nicht erstellt werden.".to_string())?,
            )
        }
        "folders.update" => {
            #[derive(Debug, Deserialize)]
            #[serde(rename_all = "camelCase")]
            struct Payload {
                folder_id: String,
                values: FolderUpdateValues,
            }
            let payload: Payload = payload_required(payload)?;
            let folder = get_folder(connection, &payload.folder_id)?
                .ok_or_else(|| "Ordner konnte nicht geladen werden.".to_string())?;
            let next_title = payload.values.title.unwrap_or(folder.title.clone());
            ensure_folder_title_available(
                connection,
                &folder.owner_id,
                &folder.project_id,
                &next_title,
                Some(&folder.id),
            )?;
            let next_parent_id = payload.values.parent_id.unwrap_or(folder.parent_id.clone());
            let next_color = payload.values.color.unwrap_or(folder.color.clone());
            connection
                .execute(
                    "UPDATE folders
                     SET title = ?2, color = ?3, parent_id = ?4, updated_at = ?5
                     WHERE id = ?1",
                    params![payload.folder_id, next_title.trim(), next_color, next_parent_id, now_iso()],
                )
                .map_err(|error| error.to_string())?;
            serialize(
                get_folder(connection, &payload.folder_id)?
                    .ok_or_else(|| "Ordner konnte nicht gespeichert werden.".to_string())?,
            )
        }
        "folders.delete" => {
            let payload: FolderDeletePayload = payload_required(payload)?;
            let now = now_iso();
            connection
                .execute(
                    "UPDATE notes SET folder_id = ?2, updated_at = ?4 WHERE folder_id = ?1 AND project_id = ?3",
                    params![payload.folder_id, payload.fallback_folder_id, payload.project_id, now],
                )
                .map_err(|error| error.to_string())?;
            connection
                .execute(
                    "UPDATE tasks SET folder_id = ?2, updated_at = ?4 WHERE folder_id = ?1 AND project_id = ?3",
                    params![payload.folder_id, payload.fallback_folder_id, payload.project_id, now],
                )
                .map_err(|error| error.to_string())?;
            connection
                .execute(
                    "DELETE FROM folders WHERE id = ?1 AND project_id = ?2",
                    params![payload.folder_id, payload.project_id],
                )
                .map_err(|error| error.to_string())?;
            serialize(json!({ "success": true }))
        }
        "notes.list" => {
            let payload: ProjectPayload = payload_required(payload)?;
            let active_profile_id = get_active_profile_id(connection)?;
            let mut statement = connection
                .prepare(
                    "SELECT id, owner_id, project_id, folder_id, title, content, tags, is_pinned, created_at, updated_at
                     FROM notes
                     WHERE owner_id = ?1 AND project_id = ?2
                     ORDER BY updated_at DESC",
                )
                .map_err(|error| error.to_string())?;
            let rows = statement
                .query_map(params![active_profile_id, payload.project_id], map_note)
                .map_err(|error| error.to_string())?;
            let notes = rows
                .collect::<rusqlite::Result<Vec<_>>>()
                .map_err(|error| error.to_string())?;
            serialize(notes)
        }
        "notes.get" => {
            let payload: NoteGetPayload = payload_required(payload)?;
            serialize(
                get_note(connection, &payload.note_id, payload.project_id.as_deref())?
                    .ok_or_else(|| "Notiz konnte nicht geladen werden.".to_string())?,
            )
        }
        "notes.create" => {
            let payload: NoteCreatePayload = payload_required(payload)?;
            if payload.values.is_pinned {
                ensure_note_pin_limit(connection, &payload.user_id, &payload.values.folder_id, None)?;
            }
            let note_id = new_id();
            let now = now_iso();
            connection
                .execute(
                    "INSERT INTO notes (id, owner_id, project_id, folder_id, title, content, tags, is_pinned, created_at, updated_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?9)",
                    params![
                        note_id,
                        payload.user_id,
                        payload.values.project_id,
                        payload.values.folder_id,
                        payload.values.title.trim(),
                        payload.values.content,
                        json!(&payload.values.tags).to_string(),
                        bool_to_int(payload.values.is_pinned),
                        now
                    ],
                )
                .map_err(|error| error.to_string())?;
            let note = get_note(connection, &note_id, None)?
                .ok_or_else(|| "Notiz konnte nicht erstellt werden.".to_string())?;
            award_note_points(connection, &note)?;
            refresh_note_fts(connection, &note_id)?;
            serialize(note)
        }
        "notes.update" => {
            let payload: NoteUpdatePayload = payload_required(payload)?;
            let note = get_note(connection, &payload.note_id, None)?
                .ok_or_else(|| "Notiz konnte nicht geladen werden.".to_string())?;
            let next_folder_id = payload.values.folder_id.unwrap_or(note.folder_id.clone());
            let next_title = payload.values.title.unwrap_or(note.title.clone());
            let next_content = payload.values.content.unwrap_or(note.content.clone());
            let next_tags = payload.values.tags.unwrap_or(note.tags.clone());
            let next_project_id = payload.values.project_id.unwrap_or(note.project_id.clone());
            let next_is_pinned = payload.values.is_pinned.unwrap_or(note.is_pinned);
            if next_is_pinned {
                ensure_note_pin_limit(connection, &note.owner_id, &next_folder_id, Some(&note.id))?;
            }
            connection
                .execute(
                    "UPDATE notes
                     SET folder_id = ?2, title = ?3, content = ?4, tags = ?5, is_pinned = ?6, project_id = ?7, updated_at = ?8
                     WHERE id = ?1",
                    params![
                        payload.note_id,
                        next_folder_id,
                        next_title,
                        next_content,
                        json!(next_tags).to_string(),
                        bool_to_int(next_is_pinned),
                        next_project_id,
                        now_iso()
                    ],
                )
                .map_err(|error| error.to_string())?;
            refresh_note_fts(connection, &payload.note_id)?;
            serialize(
                get_note(connection, &payload.note_id, None)?
                    .ok_or_else(|| "Notiz konnte nicht gespeichert werden.".to_string())?,
            )
        }
        "notes.delete" => {
            let payload: IdPayload = payload_required(payload)?;
            delete_note_fts(connection, &payload.id)?;
            connection
                .execute("DELETE FROM notes WHERE id = ?1", params![payload.id])
                .map_err(|error| error.to_string())?;
            serialize(json!({ "success": true }))
        }
        "tasks.list" => {
            let payload: ProjectPayload = payload_required(payload)?;
            let active_profile_id = get_active_profile_id(connection)?;
            let mut statement = connection
                .prepare(
                    "SELECT id, owner_id, project_id, folder_id, title, description, due_date, priority, status, points_awarded, completed_at, created_at, updated_at
                     FROM tasks
                     WHERE owner_id = ?1 AND project_id = ?2
                     ORDER BY created_at DESC",
                )
                .map_err(|error| error.to_string())?;
            let rows = statement
                .query_map(params![active_profile_id, payload.project_id], map_task)
                .map_err(|error| error.to_string())?;
            let tasks = rows
                .collect::<rusqlite::Result<Vec<_>>>()
                .map_err(|error| error.to_string())?;
            serialize(tasks)
        }
        "tasks.create" => {
            let payload: TaskCreatePayload = payload_required(payload)?;
            let task_id = new_id();
            let now = now_iso();
            let status = normalize_task_status(&payload.values.status);
            let priority = normalize_task_priority(&payload.values.priority);
            let completed_at = if status == "done" { Some(now.clone()) } else { None };
            connection
                .execute(
                    "INSERT INTO tasks (id, owner_id, project_id, folder_id, title, description, due_date, priority, status, points_awarded, completed_at, created_at, updated_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 0, ?10, ?11, ?11)",
                    params![
                        task_id,
                        payload.user_id,
                        payload.values.project_id,
                        payload.values.folder_id,
                        payload.values.title.trim(),
                        payload.values.description,
                        payload.values.due_date,
                        priority,
                        status,
                        completed_at,
                        now
                    ],
                )
                .map_err(|error| error.to_string())?;
            let task = get_task(connection, &task_id)?
                .ok_or_else(|| "Task konnte nicht erstellt werden.".to_string())?;
            apply_task_completion_rewards(connection, &task)?;
            refresh_task_fts(connection, &task_id)?;
            serialize(
                get_task(connection, &task_id)?
                    .ok_or_else(|| "Task konnte nicht geladen werden.".to_string())?,
            )
        }
        "tasks.update" => {
            let payload: TaskUpdatePayload = payload_required(payload)?;
            let task = get_task(connection, &payload.task_id)?
                .ok_or_else(|| "Task konnte nicht geladen werden.".to_string())?;
            let next_status = normalize_task_status(
                payload
                    .values
                    .status
                    .as_deref()
                    .unwrap_or(task.status.as_str()),
            );
            let next_description = payload.values.description.unwrap_or(task.description.clone());
            let next_due_date = payload.values.due_date.unwrap_or(task.due_date.clone());
            let next_folder_id = payload.values.folder_id.unwrap_or(task.folder_id.clone());
            let next_priority = normalize_task_priority(
                payload
                    .values
                    .priority
                    .as_deref()
                    .unwrap_or(task.priority.as_str()),
            );
            let next_project_id = payload.values.project_id.unwrap_or(task.project_id.clone());
            let next_title = payload.values.title.unwrap_or(task.title.clone());
            let completed_at = if task.status != "done" && next_status == "done" {
                Some(now_iso())
            } else if next_status == "done" {
                task.completed_at.clone().or_else(|| Some(now_iso()))
            } else {
                None
            };
            let points_awarded = if task.status != "done" && next_status == "done" {
                false
            } else {
                task.points_awarded
            };
            connection
                .execute(
                    "UPDATE tasks
                     SET description = ?2, due_date = ?3, folder_id = ?4, priority = ?5, project_id = ?6, status = ?7, title = ?8, completed_at = ?9, points_awarded = ?10, updated_at = ?11
                     WHERE id = ?1",
                    params![
                        payload.task_id,
                        next_description,
                        next_due_date,
                        next_folder_id,
                        next_priority,
                        next_project_id,
                        next_status,
                        next_title,
                        completed_at,
                        bool_to_int(points_awarded),
                        now_iso()
                    ],
                )
                .map_err(|error| error.to_string())?;
            let updated_task = get_task(connection, &payload.task_id)?
                .ok_or_else(|| "Task konnte nicht gespeichert werden.".to_string())?;
            apply_task_completion_rewards(connection, &updated_task)?;
            refresh_task_fts(connection, &payload.task_id)?;
            serialize(
                get_task(connection, &payload.task_id)?
                    .ok_or_else(|| "Task konnte nicht gespeichert werden.".to_string())?,
            )
        }
        "tasks.delete" => {
            let payload: IdPayload = payload_required(payload)?;
            delete_task_fts(connection, &payload.id)?;
            connection
                .execute("DELETE FROM tasks WHERE id = ?1", params![payload.id])
                .map_err(|error| error.to_string())?;
            serialize(json!({ "success": true }))
        }
        "pointEvents.list" => {
            #[derive(Debug, Deserialize)]
            #[serde(rename_all = "camelCase")]
            struct Payload {
                user_id: String,
            }
            let payload: Payload = payload_required(payload)?;
            let mut statement = connection
                .prepare(
                    "SELECT id, user_id, source_type, source_id, points, created_at
                     FROM point_events
                     WHERE user_id = ?1
                     ORDER BY created_at DESC
                     LIMIT 25",
                )
                .map_err(|error| error.to_string())?;
            let rows = statement
                .query_map(params![payload.user_id], |row| {
                    Ok(PointEventRecord {
                        created_at: row.get(5)?,
                        id: row.get(0)?,
                        points: row.get(4)?,
                        source_id: row.get(3)?,
                        source_type: row.get(2)?,
                        user_id: row.get(1)?,
                    })
                })
                .map_err(|error| error.to_string())?;
            let events = rows
                .collect::<rusqlite::Result<Vec<_>>>()
                .map_err(|error| error.to_string())?;
            serialize(events)
        }
        "workspaces.getOrCreateDefault" => {
            #[derive(Debug, Deserialize)]
            #[serde(rename_all = "camelCase")]
            struct Payload {
                user_id: String,
            }
            let payload: Payload = payload_required(payload)?;
            serialize(ensure_default_workspace(connection, &payload.user_id)?)
        }
        "workspaces.list" => {
            #[derive(Debug, Deserialize)]
            #[serde(rename_all = "camelCase")]
            struct Payload {
                user_id: String,
            }
            let payload: Payload = payload_required(payload)?;
            let mut statement = connection
                .prepare(
                    "SELECT id, owner_id, title, is_default, created_at, updated_at
                     FROM workspaces
                     WHERE owner_id = ?1
                     ORDER BY created_at ASC",
                )
                .map_err(|error| error.to_string())?;
            let rows = statement
                .query_map(params![payload.user_id], |row| {
                    Ok(WorkspaceRecord {
                        created_at: row.get(4)?,
                        id: row.get(0)?,
                        is_default: int_to_bool(row.get::<_, i64>(3)?),
                        owner_id: row.get(1)?,
                        title: row.get(2)?,
                        updated_at: row.get(5)?,
                    })
                })
                .map_err(|error| error.to_string())?;
            let workspaces = rows
                .collect::<rusqlite::Result<Vec<_>>>()
                .map_err(|error| error.to_string())?;
            serialize(workspaces)
        }
        "workspaces.create" => {
            let payload: WorkspaceCreatePayload = payload_required(payload)?;
            serialize(create_workspace(connection, &payload.user_id, payload.values)?)
        }
        "workspaces.update" => {
            let payload: WorkspaceUpdatePayload = payload_required(payload)?;
            let workspace = get_workspace(connection, &payload.workspace_id)?
                .ok_or_else(|| "Workspace konnte nicht geladen werden.".to_string())?;
            let next_title = payload.values.title.unwrap_or(workspace.title.clone());
            let next_is_default = payload.values.is_default.unwrap_or(workspace.is_default);
            if next_is_default {
                connection
                    .execute(
                        "UPDATE workspaces SET is_default = 0, updated_at = ?2 WHERE owner_id = ?1",
                        params![workspace.owner_id, now_iso()],
                    )
                    .map_err(|error| error.to_string())?;
            }
            connection
                .execute(
                    "UPDATE workspaces
                     SET title = ?2, is_default = ?3, updated_at = ?4
                     WHERE id = ?1",
                    params![payload.workspace_id, next_title.trim(), bool_to_int(next_is_default), now_iso()],
                )
                .map_err(|error| error.to_string())?;
            ensure_workspace_project_state(connection, &payload.workspace_id, &workspace.owner_id)?;
            serialize(
                get_workspace(connection, &payload.workspace_id)?
                    .ok_or_else(|| "Workspace konnte nicht aktualisiert werden.".to_string())?,
            )
        }
        "workspaces.delete" => {
            let payload: WorkspaceDeletePayload = payload_required(payload)?;
            serialize(delete_workspace(connection, &payload.workspace_id)?)
        }
        "canvasItems.list" => {
            let payload: CanvasItemsPayload = payload_required(payload)?;
            let mut statement = connection
                .prepare(
                    "SELECT id, workspace_id, owner_id, type, title, content, position_x, position_y, width, height, meta, created_at, updated_at
                     FROM canvas_items
                     WHERE workspace_id = ?1
                     ORDER BY created_at ASC",
                )
                .map_err(|error| error.to_string())?;
            let rows = statement
                .query_map(params![payload.workspace_id], |row| {
                    Ok(CanvasItemRecord {
                        content: row.get(5)?,
                        created_at: row.get(11)?,
                        height: row.get(9)?,
                        id: row.get(0)?,
                        meta: parse_json_text(row.get(10)?, json!({})),
                        owner_id: row.get(2)?,
                        position_x: row.get(6)?,
                        position_y: row.get(7)?,
                        title: row.get(4)?,
                        r#type: row.get(3)?,
                        updated_at: row.get(12)?,
                        width: row.get(8)?,
                        workspace_id: row.get(1)?,
                    })
                })
                .map_err(|error| error.to_string())?;
            let items = rows
                .collect::<rusqlite::Result<Vec<_>>>()
                .map_err(|error| error.to_string())?;
            serialize(items)
        }
        "canvasItems.create" => {
            let payload: CanvasItemCreatePayload = payload_required(payload)?;
            if payload.values.r#type == "note" {
                if let Some(note_id) = payload.values.meta.get("note_id").and_then(Value::as_str) {
                    let existing: Option<String> = connection
                        .query_row(
                            "SELECT id FROM canvas_items
                             WHERE workspace_id = ?1 AND type = 'note' AND json_extract(meta, '$.note_id') = ?2
                             LIMIT 1",
                            params![payload.values.workspace_id, note_id],
                            |row| row.get(0),
                        )
                        .optional()
                        .map_err(|error| error.to_string())?;
                    if existing.is_some() {
                        return Err(
                            "duplicate key value violates unique constraint \"canvas_items_workspace_note_unique\""
                                .to_string(),
                        );
                    }
                }
            }
            if payload.values.r#type == "task" {
                if let Some(task_id) = payload.values.meta.get("task_id").and_then(Value::as_str) {
                    let existing: Option<String> = connection
                        .query_row(
                            "SELECT id FROM canvas_items
                             WHERE workspace_id = ?1 AND type = 'task' AND json_extract(meta, '$.task_id') = ?2
                             LIMIT 1",
                            params![payload.values.workspace_id, task_id],
                            |row| row.get(0),
                        )
                        .optional()
                        .map_err(|error| error.to_string())?;
                    if existing.is_some() {
                        return Err(
                            "duplicate key value violates unique constraint \"canvas_items_workspace_task_unique\""
                                .to_string(),
                        );
                    }
                }
            }
            let item_id = new_id();
            let now = now_iso();
            connection
                .execute(
                    "INSERT INTO canvas_items (id, workspace_id, owner_id, type, title, content, position_x, position_y, width, height, meta, created_at, updated_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?12)",
                    params![
                        item_id,
                        payload.values.workspace_id,
                        payload.owner_id,
                        payload.values.r#type,
                        payload.values.title,
                        payload.values.content,
                        payload.values.position_x,
                        payload.values.position_y,
                        payload.values.width,
                        payload.values.height,
                        json_text(&payload.values.meta),
                        now
                    ],
                )
                .map_err(|error| error.to_string())?;
            serialize(
                get_canvas_item(connection, &item_id)?
                    .ok_or_else(|| "Canvas-Item konnte nicht erstellt werden.".to_string())?,
            )
        }
        "canvasItems.update" => {
            let payload: CanvasItemUpdatePayload = payload_required(payload)?;
            let item = get_canvas_item(connection, &payload.item_id)?
                .ok_or_else(|| "Canvas-Item konnte nicht geladen werden.".to_string())?;
            let next_meta = payload.values.meta.unwrap_or(item.meta);
            connection
                .execute(
                    "UPDATE canvas_items
                     SET content = ?2, height = ?3, meta = ?4, position_x = ?5, position_y = ?6, title = ?7, type = ?8, width = ?9, workspace_id = ?10, updated_at = ?11
                     WHERE id = ?1",
                    params![
                        payload.item_id,
                        payload.values.content.unwrap_or(item.content),
                        payload.values.height.unwrap_or(item.height),
                        json_text(&next_meta),
                        payload.values.position_x.unwrap_or(item.position_x),
                        payload.values.position_y.unwrap_or(item.position_y),
                        payload.values.title.unwrap_or(item.title),
                        payload.values.r#type.unwrap_or(item.r#type),
                        payload.values.width.unwrap_or(item.width),
                        payload.values.workspace_id.unwrap_or(item.workspace_id),
                        now_iso()
                    ],
                )
                .map_err(|error| error.to_string())?;
            serialize(
                get_canvas_item(connection, &payload.item_id)?
                    .ok_or_else(|| "Canvas-Item konnte nicht aktualisiert werden.".to_string())?,
            )
        }
        "canvasItems.delete" => {
            let payload: IdPayload = payload_required(payload)?;
            connection
                .execute("DELETE FROM canvas_items WHERE id = ?1", params![payload.id])
                .map_err(|error| error.to_string())?;
            serialize(json!({ "success": true }))
        }
        "prompts.list" => {
            let payload: CanvasItemsPayload = payload_required(payload)?;
            let mut statement = connection
                .prepare(
                    "SELECT id, workspace_id, user_id, prompt_text, target_item_ids, created_at
                     FROM prompts
                     WHERE workspace_id = ?1
                     ORDER BY created_at DESC
                     LIMIT 20",
                )
                .map_err(|error| error.to_string())?;
            let rows = statement
                .query_map(params![payload.workspace_id], |row| {
                    Ok(PromptRecord {
                        created_at: row.get(5)?,
                        id: row.get(0)?,
                        prompt_text: row.get(3)?,
                        target_item_ids: parse_json_text(row.get(4)?, json!([])),
                        user_id: row.get(2)?,
                        workspace_id: row.get(1)?,
                    })
                })
                .map_err(|error| error.to_string())?;
            let prompts = rows
                .collect::<rusqlite::Result<Vec<_>>>()
                .map_err(|error| error.to_string())?;
            serialize(prompts)
        }
        "prompts.create" => {
            let payload: PromptCreatePayload = payload_required(payload)?;
            let prompt_id = new_id();
            connection
                .execute(
                    "INSERT INTO prompts (id, workspace_id, user_id, prompt_text, target_item_ids, created_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                    params![
                        prompt_id,
                        payload.values.workspace_id,
                        payload.user_id,
                        payload.values.prompt_text,
                        json_text(&payload.values.target_item_ids),
                        now_iso()
                    ],
                )
                .map_err(|error| error.to_string())?;
            serialize(
                get_prompt(connection, &prompt_id)?
                    .ok_or_else(|| "Prompt konnte nicht gespeichert werden.".to_string())?,
            )
        }
        "canvasConnections.list" => {
            let payload: CanvasItemsPayload = payload_required(payload)?;
            let mut statement = connection
                .prepare(
                    "SELECT id, workspace_id, owner_id, source_item_id, target_item_id, label, created_at, updated_at
                     FROM canvas_connections
                     WHERE workspace_id = ?1
                     ORDER BY created_at ASC",
                )
                .map_err(|error| error.to_string())?;
            let rows = statement
                .query_map(params![payload.workspace_id], |row| {
                    Ok(CanvasConnectionRecord {
                        created_at: row.get(6)?,
                        id: row.get(0)?,
                        label: row.get(5)?,
                        owner_id: row.get(2)?,
                        source_item_id: row.get(3)?,
                        target_item_id: row.get(4)?,
                        updated_at: row.get(7)?,
                        workspace_id: row.get(1)?,
                    })
                })
                .map_err(|error| error.to_string())?;
            let connections = rows
                .collect::<rusqlite::Result<Vec<_>>>()
                .map_err(|error| error.to_string())?;
            serialize(connections)
        }
        "canvasConnections.create" => {
            let payload: CanvasConnectionCreatePayload = payload_required(payload)?;
            let existing: Option<String> = connection
                .query_row(
                    "SELECT id FROM canvas_connections
                     WHERE workspace_id = ?1 AND source_item_id = ?2 AND target_item_id = ?3
                     LIMIT 1",
                    params![
                        payload.values.workspace_id,
                        payload.values.source_item_id,
                        payload.values.target_item_id
                    ],
                    |row| row.get(0),
                )
                .optional()
                .map_err(|error| error.to_string())?;
            if existing.is_some() {
                return Err(
                    "duplicate key value violates unique constraint \"canvas_connections_workspace_pair_unique\""
                        .to_string(),
                );
            }
            let connection_id = new_id();
            connection
                .execute(
                    "INSERT INTO canvas_connections (id, workspace_id, owner_id, source_item_id, target_item_id, label, created_at, updated_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7)",
                    params![
                        connection_id,
                        payload.values.workspace_id,
                        payload.owner_id,
                        payload.values.source_item_id,
                        payload.values.target_item_id,
                        payload.values.label,
                        now_iso()
                    ],
                )
                .map_err(|error| error.to_string())?;
            serialize(
                get_canvas_connection(connection, &connection_id)?
                    .ok_or_else(|| "Canvas-Verbindung konnte nicht erstellt werden.".to_string())?,
            )
        }
        "canvasConnections.delete" => {
            let payload: IdPayload = payload_required(payload)?;
            connection
                .execute("DELETE FROM canvas_connections WHERE id = ?1", params![payload.id])
                .map_err(|error| error.to_string())?;
            serialize(json!({ "success": true }))
        }
        "chatThreads.list" => {
            let payload: ProjectPayload = payload_required(payload)?;
            let mut statement = connection
                .prepare(
                    "SELECT id, project_id, owner_id, title, summary, last_active_at, archived_at, created_at, updated_at
                     FROM chat_threads
                     WHERE project_id = ?1 AND archived_at IS NULL
                     ORDER BY last_active_at DESC",
                )
                .map_err(|error| error.to_string())?;
            let rows = statement
                .query_map(params![payload.project_id], |row| {
                    Ok(ChatThreadRecord {
                        archived_at: row.get(6)?,
                        created_at: row.get(7)?,
                        id: row.get(0)?,
                        last_active_at: row.get(5)?,
                        owner_id: row.get(2)?,
                        project_id: row.get(1)?,
                        summary: row.get(4)?,
                        title: row.get(3)?,
                        updated_at: row.get(8)?,
                    })
                })
                .map_err(|error| error.to_string())?;
            let threads = rows
                .collect::<rusqlite::Result<Vec<_>>>()
                .map_err(|error| error.to_string())?;
            serialize(threads)
        }
        "chatThreads.create" => {
            let payload: ChatThreadCreatePayload = payload_required(payload)?;
            let thread_id = new_id();
            let now = now_iso();
            connection
                .execute(
                    "INSERT INTO chat_threads (id, project_id, owner_id, title, summary, last_active_at, archived_at, created_at, updated_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, NULL, ?6, ?6)",
                    params![
                        thread_id,
                        payload.values.project_id,
                        payload.owner_id,
                        payload.values.title,
                        payload.values.summary,
                        now
                    ],
                )
                .map_err(|error| error.to_string())?;
            serialize(
                get_chat_thread(connection, &thread_id)?
                    .ok_or_else(|| "Chat-Thread konnte nicht erstellt werden.".to_string())?,
            )
        }
        "chatThreads.update" => {
            let payload: ChatThreadUpdatePayload = payload_required(payload)?;
            let thread = get_chat_thread(connection, &payload.thread_id)?
                .ok_or_else(|| "Chat-Thread konnte nicht geladen werden.".to_string())?;
            let next_title = payload.values.title.unwrap_or(thread.title.clone());
            let next_summary = payload.values.summary.unwrap_or(thread.summary.clone());
            let next_last_active_at = payload.values.last_active_at.unwrap_or(thread.last_active_at);
            let next_archived_at = payload.values.archived_at.unwrap_or(thread.archived_at);
            connection
                .execute(
                    "UPDATE chat_threads
                     SET title = ?2, summary = ?3, last_active_at = ?4, archived_at = ?5, updated_at = ?6
                     WHERE id = ?1",
                    params![
                        payload.thread_id,
                        next_title,
                        next_summary,
                        next_last_active_at,
                        next_archived_at,
                        now_iso()
                    ],
                )
                .map_err(|error| error.to_string())?;
            refresh_chat_messages_fts_for_thread(connection, &payload.thread_id)?;
            serialize(
                get_chat_thread(connection, &payload.thread_id)?
                    .ok_or_else(|| "Chat-Thread konnte nicht gespeichert werden.".to_string())?,
            )
        }
        "chatMessages.list" => {
            let payload: ThreadPayload = payload_required(payload)?;
            let mut statement = connection
                .prepare(
                    "SELECT id, thread_id, project_id, owner_id, role, content, tool_calls, tool_results, created_at
                     FROM chat_messages
                     WHERE thread_id = ?1
                     ORDER BY created_at ASC",
                )
                .map_err(|error| error.to_string())?;
            let rows = statement
                .query_map(params![payload.thread_id], |row| {
                    Ok(ChatMessageRecord {
                        content: row.get(5)?,
                        created_at: row.get(8)?,
                        id: row.get(0)?,
                        owner_id: row.get(3)?,
                        project_id: row.get(2)?,
                        role: row.get(4)?,
                        thread_id: row.get(1)?,
                        tool_calls: parse_json_text(row.get(6)?, json!([])),
                        tool_results: parse_json_text(row.get(7)?, json!([])),
                    })
                })
                .map_err(|error| error.to_string())?;
            let messages = rows
                .collect::<rusqlite::Result<Vec<_>>>()
                .map_err(|error| error.to_string())?;
            serialize(messages)
        }
        "chatMessages.create" => {
            let payload: ChatMessageCreatePayload = payload_required(payload)?;
            let message_id = new_id();
            connection
                .execute(
                    "INSERT INTO chat_messages (id, thread_id, project_id, owner_id, role, content, tool_calls, tool_results, created_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
                    params![
                        message_id,
                        payload.values.thread_id,
                        payload.values.project_id,
                        payload.owner_id,
                        payload.values.role,
                        payload.values.content,
                        json_text(&payload.values.tool_calls),
                        json_text(&payload.values.tool_results),
                        now_iso()
                    ],
                )
                .map_err(|error| error.to_string())?;
            refresh_chat_messages_fts_for_thread(connection, &payload.values.thread_id)?;
            serialize(
                get_chat_message(connection, &message_id)?
                    .ok_or_else(|| "Chat-Nachricht konnte nicht gespeichert werden.".to_string())?,
            )
        }
        "chatContextPins.list" => {
            let payload: ThreadPayload = payload_required(payload)?;
            let mut statement = connection
                .prepare(
                    "SELECT id, thread_id, project_id, owner_id, entity_type, entity_id, created_at
                     FROM chat_context_pins
                     WHERE thread_id = ?1
                     ORDER BY created_at ASC",
                )
                .map_err(|error| error.to_string())?;
            let rows = statement
                .query_map(params![payload.thread_id], |row| {
                    Ok(ChatContextPinRecord {
                        created_at: row.get(6)?,
                        entity_id: row.get(5)?,
                        entity_type: row.get(4)?,
                        id: row.get(0)?,
                        owner_id: row.get(3)?,
                        project_id: row.get(2)?,
                        thread_id: row.get(1)?,
                    })
                })
                .map_err(|error| error.to_string())?;
            let pins = rows
                .collect::<rusqlite::Result<Vec<_>>>()
                .map_err(|error| error.to_string())?;
            serialize(pins)
        }
        "chatContextPins.pin" => {
            let payload: ChatContextPinCreatePayload = payload_required(payload)?;
            let existing_pin_id: Option<String> = connection
                .query_row(
                    "SELECT id FROM chat_context_pins
                     WHERE thread_id = ?1 AND entity_type = ?2 AND entity_id = ?3
                     LIMIT 1",
                    params![
                        payload.values.thread_id,
                        payload.values.entity_type,
                        payload.values.entity_id
                    ],
                    |row| row.get(0),
                )
                .optional()
                .map_err(|error| error.to_string())?;
            if let Some(pin_id) = existing_pin_id {
                return serialize(
                    get_chat_pin(connection, &pin_id)?
                        .ok_or_else(|| "Chat-Kontext konnte nicht geladen werden.".to_string())?,
                );
            }
            let pin_id = new_id();
            connection
                .execute(
                    "INSERT INTO chat_context_pins (id, thread_id, project_id, owner_id, entity_type, entity_id, created_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                    params![
                        pin_id,
                        payload.values.thread_id,
                        payload.values.project_id,
                        payload.owner_id,
                        payload.values.entity_type,
                        payload.values.entity_id,
                        now_iso()
                    ],
                )
                .map_err(|error| error.to_string())?;
            serialize(
                get_chat_pin(connection, &pin_id)?
                    .ok_or_else(|| "Chat-Kontext konnte nicht angeheftet werden.".to_string())?,
            )
        }
        "chatContextPins.unpin" => {
            let payload: ChatContextPinDeletePayload = payload_required(payload)?;
            connection
                .execute("DELETE FROM chat_context_pins WHERE id = ?1", params![payload.pin_id])
                .map_err(|error| error.to_string())?;
            serialize(json!({ "success": true }))
        }
        "projectOverview.get" => {
            let payload: ProjectPayload = payload_required(payload)?;
            serialize(get_project_overview(connection, &payload.project_id)?)
        }
        "projectOverview.upsert" => {
            let payload: ProjectOverviewUpsertPayload = payload_required(payload)?;
            let now = now_iso();
            connection
                .execute(
                    "INSERT INTO project_overviews (
                       project_id, owner_id, vision, current_status, next_milestones, key_risks, open_questions,
                       recent_decisions, active_tasks, created_at, updated_at
                     ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?10)
                     ON CONFLICT(project_id) DO UPDATE SET
                       owner_id = excluded.owner_id,
                       vision = excluded.vision,
                       current_status = excluded.current_status,
                       next_milestones = excluded.next_milestones,
                       key_risks = excluded.key_risks,
                       open_questions = excluded.open_questions,
                       recent_decisions = excluded.recent_decisions,
                       active_tasks = excluded.active_tasks,
                       updated_at = excluded.updated_at",
                    params![
                        payload.values.project_id,
                        payload.owner_id,
                        payload.values.vision,
                        payload.values.current_status,
                        json!(payload.values.next_milestones).to_string(),
                        json!(payload.values.key_risks).to_string(),
                        json!(payload.values.open_questions).to_string(),
                        json!(payload.values.recent_decisions).to_string(),
                        json!(payload.values.active_tasks).to_string(),
                        now
                    ],
                )
                .map_err(|error| error.to_string())?;
            serialize(
                get_project_overview(connection, &payload.values.project_id)?
                    .ok_or_else(|| "Projektübersicht konnte nicht gespeichert werden.".to_string())?,
            )
        }
        "projectMemories.list" => {
            let payload: ProjectPayload = payload_required(payload)?;
            let mut statement = connection
                .prepare(
                    "SELECT id, project_id, thread_id, owner_id, scope, kind, content, source_entity_type, source_entity_id, metadata, created_at, updated_at
                     FROM project_memories
                     WHERE project_id = ?1
                     ORDER BY updated_at DESC
                     LIMIT 40",
                )
                .map_err(|error| error.to_string())?;
            let rows = statement
                .query_map(params![payload.project_id], |row| {
                    Ok(ProjectMemoryRecord {
                        content: row.get(6)?,
                        created_at: row.get(10)?,
                        id: row.get(0)?,
                        kind: row.get(5)?,
                        metadata: parse_json_text(row.get(9)?, json!({})),
                        owner_id: row.get(3)?,
                        project_id: row.get(1)?,
                        scope: row.get(4)?,
                        source_entity_id: row.get(8)?,
                        source_entity_type: row.get(7)?,
                        thread_id: row.get(2)?,
                        updated_at: row.get(11)?,
                    })
                })
                .map_err(|error| error.to_string())?;
            let memories = rows
                .collect::<rusqlite::Result<Vec<_>>>()
                .map_err(|error| error.to_string())?;
            serialize(memories)
        }
        "projectSearch.search" => {
            let payload: ProjectSearchPayload = payload_required(payload)?;
            let query = payload.query.trim();
            if query.is_empty() {
                return serialize(Vec::<ProjectSearchResultRecord>::new());
            }
            let mut statement = connection
                .prepare(
                    "SELECT entity_type, entity_id, title, snippet, rank
                     FROM (
                       SELECT 'note' AS entity_type, entity_id, title, substr(content, 1, 280) AS snippet, (1.0 / (1.0 + abs(bm25(notes_fts)))) AS rank
                       FROM notes_fts
                       WHERE notes_fts MATCH ?1 AND project_id = ?2
                       UNION ALL
                       SELECT 'task' AS entity_type, entity_id, title, substr(description, 1, 280) AS snippet, (1.0 / (1.0 + abs(bm25(tasks_fts)))) AS rank
                       FROM tasks_fts
                       WHERE tasks_fts MATCH ?1 AND project_id = ?2
                       UNION ALL
                       SELECT 'memory' AS entity_type, entity_id, kind AS title, substr(content, 1, 280) AS snippet, (1.0 / (1.0 + abs(bm25(project_memories_fts)))) AS rank
                       FROM project_memories_fts
                       WHERE project_memories_fts MATCH ?1 AND project_id = ?2
                       UNION ALL
                       SELECT 'chat_message' AS entity_type, entity_id, thread_title AS title, substr(content, 1, 280) AS snippet, (1.0 / (1.0 + abs(bm25(chat_messages_fts)))) AS rank
                       FROM chat_messages_fts
                       WHERE chat_messages_fts MATCH ?1 AND project_id = ?2
                     )
                     ORDER BY rank DESC, title ASC
                     LIMIT ?3",
                )
                .map_err(|error| error.to_string())?;
            let rows = statement
                .query_map(
                    params![query, payload.project_id, payload.limit.unwrap_or(8).max(1) as i64],
                    |row| {
                        Ok(ProjectSearchResultRecord {
                            entity_id: row.get(1)?,
                            entity_type: row.get(0)?,
                            rank: row.get(4)?,
                            snippet: row.get(3)?,
                            title: row.get(2)?,
                        })
                    },
                )
                .map_err(|error| error.to_string())?;
            let results = rows
                .collect::<rusqlite::Result<Vec<_>>>()
                .map_err(|error| error.to_string())?;
            serialize(results)
        }
        _ => Err(format!("Unsupported local DB action: {action}")),
    }
}

fn clear_all_user_tables(connection: &Connection) -> AppResult<()> {
    connection
        .execute_batch(
            "
            DELETE FROM chat_context_pins;
            DELETE FROM chat_messages;
            DELETE FROM project_memories;
            DELETE FROM chat_threads;
            DELETE FROM project_overviews;
            DELETE FROM migration_warnings;
            DELETE FROM prompts;
            DELETE FROM canvas_connections;
            DELETE FROM canvas_items;
            DELETE FROM shared_items;
            DELETE FROM activities;
            DELETE FROM notifications;
            DELETE FROM friendships;
            DELETE FROM point_events;
            DELETE FROM tasks;
            DELETE FROM notes;
            DELETE FROM folders;
            DELETE FROM workspaces;
            DELETE FROM profiles;
            DELETE FROM notes_fts;
            DELETE FROM tasks_fts;
            DELETE FROM project_memories_fts;
            DELETE FROM chat_messages_fts;
            DELETE FROM app_meta;
            ",
        )
        .map_err(|error| error.to_string())?;
    Ok(())
}

fn value_to_sql_value(value: &Value) -> SqlValue {
    match value {
        Value::Null => SqlValue::Null,
        Value::Bool(entry) => SqlValue::Integer(bool_to_int(*entry)),
        Value::Number(entry) => entry
            .as_i64()
            .map(SqlValue::Integer)
            .or_else(|| entry.as_f64().map(SqlValue::Real))
            .unwrap_or(SqlValue::Null),
        Value::String(entry) => SqlValue::Text(entry.clone()),
        Value::Array(_) | Value::Object(_) => SqlValue::Text(json_text(value)),
    }
}

fn import_table_rows(connection: &Connection, table: &str, columns: &[&str], rows: &[Value]) -> AppResult<()> {
    if rows.is_empty() {
        return Ok(());
    }

    let placeholders = (1..=columns.len())
        .map(|index| format!("?{index}"))
        .collect::<Vec<_>>()
        .join(", ");
    let sql = format!(
        "INSERT OR REPLACE INTO {table} ({}) VALUES ({placeholders})",
        columns.join(", ")
    );

    let mut statement = connection.prepare(&sql).map_err(|error| error.to_string())?;
    for row in rows {
        let object = row
            .as_object()
            .ok_or_else(|| format!("Import row for {table} must be a JSON object."))?;
        let values = columns
            .iter()
            .map(|column| value_to_sql_value(object.get(*column).unwrap_or(&Value::Null)))
            .collect::<Vec<_>>();
        statement
            .execute(params_from_iter(values))
            .map_err(|error| error.to_string())?;
    }

    Ok(())
}

pub fn create_app_state() -> AppState {
    AppState {
        db_path: default_data_dir(),
    }
}

pub fn initialize_database(state: &AppState) -> AppResult<()> {
    with_connection(state, |connection| {
        ensure_bootstrap(connection)?;
        rebuild_all_fts(connection)?;
        Ok(())
    })
}

#[tauri::command]
pub fn bootstrap_local_session(state: State<'_, AppState>) -> AppResult<BootstrapSessionResponse> {
    with_connection(state.inner(), ensure_bootstrap)
}

#[tauri::command]
pub fn get_local_db_path(state: State<'_, AppState>) -> AppResult<String> {
    Ok(state.db_path.to_string_lossy().into_owned())
}

#[tauri::command]
pub fn local_db_execute(
    state: State<'_, AppState>,
    action: String,
    payload: Option<Value>,
) -> AppResult<Value> {
    with_connection(state.inner(), |connection| local_db_execute_inner(connection, &action, payload))
}

#[tauri::command]
pub fn import_supabase_snapshot(
    state: State<'_, AppState>,
    snapshot: SupabaseImportSnapshot,
) -> AppResult<ImportReport> {
    with_connection(state.inner(), |connection| {
        clear_all_user_tables(connection)?;

        let table_plan: [(&str, &[&str], &Vec<Value>); 19] = [
            (
                "profiles",
                &[
                    "id",
                    "email",
                    "username",
                    "display_name",
                    "avatar_seed",
                    "points_balance",
                    "current_streak",
                    "longest_streak",
                    "active_theme",
                    "theme_mode",
                    "accent_color",
                    "created_at",
                    "updated_at",
                ],
                &snapshot.profiles,
            ),
            (
                "workspaces",
                &["id", "owner_id", "title", "is_default", "created_at", "updated_at"],
                &snapshot.workspaces,
            ),
            (
                "folders",
                &["id", "owner_id", "project_id", "title", "color", "parent_id", "created_at", "updated_at"],
                &snapshot.folders,
            ),
            (
                "notes",
                &["id", "owner_id", "project_id", "folder_id", "title", "content", "tags", "is_pinned", "created_at", "updated_at"],
                &snapshot.notes,
            ),
            (
                "tasks",
                &[
                    "id",
                    "owner_id",
                    "project_id",
                    "folder_id",
                    "title",
                    "description",
                    "due_date",
                    "priority",
                    "status",
                    "points_awarded",
                    "completed_at",
                    "created_at",
                    "updated_at",
                ],
                &snapshot.tasks,
            ),
            (
                "point_events",
                &["id", "user_id", "source_type", "source_id", "source_day", "points", "created_at"],
                &snapshot.point_events,
            ),
            (
                "canvas_items",
                &["id", "workspace_id", "owner_id", "type", "title", "content", "position_x", "position_y", "width", "height", "meta", "created_at", "updated_at"],
                &snapshot.canvas_items,
            ),
            (
                "canvas_connections",
                &["id", "workspace_id", "owner_id", "source_item_id", "target_item_id", "label", "created_at", "updated_at"],
                &snapshot.canvas_connections,
            ),
            (
                "prompts",
                &["id", "workspace_id", "user_id", "prompt_text", "target_item_ids", "created_at"],
                &snapshot.prompts,
            ),
            (
                "chat_threads",
                &["id", "project_id", "owner_id", "title", "summary", "last_active_at", "archived_at", "created_at", "updated_at"],
                &snapshot.chat_threads,
            ),
            (
                "chat_messages",
                &["id", "thread_id", "project_id", "owner_id", "role", "content", "tool_calls", "tool_results", "created_at"],
                &snapshot.chat_messages,
            ),
            (
                "chat_context_pins",
                &["id", "thread_id", "project_id", "owner_id", "entity_type", "entity_id", "created_at"],
                &snapshot.chat_context_pins,
            ),
            (
                "project_overviews",
                &["project_id", "owner_id", "vision", "current_status", "next_milestones", "key_risks", "open_questions", "recent_decisions", "active_tasks", "created_at", "updated_at"],
                &snapshot.project_overviews,
            ),
            (
                "project_memories",
                &["id", "project_id", "thread_id", "owner_id", "scope", "kind", "content", "source_entity_type", "source_entity_id", "metadata", "created_at", "updated_at"],
                &snapshot.project_memories,
            ),
            (
                "migration_warnings",
                &["id", "owner_id", "entity_type", "entity_id", "message", "created_at"],
                &snapshot.migration_warnings,
            ),
            (
                "friendships",
                &["id", "requester_id", "addressee_id", "status", "created_at", "updated_at"],
                &snapshot.friendships,
            ),
            (
                "notifications",
                &["id", "user_id", "kind", "payload", "is_read", "read_at", "created_at", "updated_at"],
                &snapshot.notifications,
            ),
            (
                "activities",
                &["id", "user_id", "activity_type", "payload", "created_at"],
                &snapshot.activities,
            ),
            (
                "shared_items",
                &["id", "owner_id", "shared_with_id", "item_type", "item_id", "permission", "created_at"],
                &snapshot.shared_items,
            ),
        ];

        let mut counts = BTreeMap::new();
        for (table, columns, rows) in table_plan {
            import_table_rows(connection, table, columns, rows)?;
            counts.insert(table.to_string(), rows.len());
        }

        let active_profile_id = snapshot
            .profiles
            .iter()
            .filter_map(|row| row.get("id").and_then(Value::as_str))
            .next()
            .map(ToOwned::to_owned)
            .unwrap_or_else(|| LOCAL_PROFILE_ID.to_string());

        set_meta(connection, "active_profile_id", &active_profile_id)?;
        ensure_default_workspace(connection, &active_profile_id)?;
        rebuild_all_fts(connection)?;

        Ok(ImportReport {
            active_profile_id,
            db_path: state.db_path.to_string_lossy().into_owned(),
            imported_counts: counts,
        })
    })
}
