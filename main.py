import glob
import os
import re
import tempfile
import threading
import uuid
from datetime import datetime, timedelta, timezone

from dotenv import load_dotenv
from fastapi import BackgroundTasks, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from supabase import Client, create_client
import yt_dlp

load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_SERVICE_KEY = os.getenv("SUPABASE_SERVICE_KEY")

if not SUPABASE_URL or not SUPABASE_SERVICE_KEY:
    raise RuntimeError("SUPABASE_URL dan SUPABASE_SERVICE_KEY wajib diisi di file .env")

supabase: Client = create_client(SUPABASE_URL, SUPABASE_SERVICE_KEY)

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Length", "Content-Disposition"],
)

DOWNLOAD_DIR = os.path.join(tempfile.gettempdir(), "video_downloader_hybrid")
os.makedirs(DOWNLOAD_DIR, exist_ok=True)

DELETE_DELAY_SECONDS = 60
FALLBACK_DELETE_SECONDS = 600

active_timers: dict[str, threading.Timer] = {}
timer_lock = threading.Lock()

download_jobs: dict[str, dict] = {}
jobs_lock = threading.Lock()

ANSI_ESCAPE = re.compile(r"\x1B(?:[@-Z\\-_]|\[[0-?]*[ -/]*[@-~])")


def clean_error(msg: Exception | str) -> str:
    return ANSI_ESCAPE.sub("", str(msg)).strip()


def base_ydl_opts() -> dict:
    return {
        "quiet": True,
        "no_warnings": True,
        "nocolor": True,
        "cachedir": False,
        "retries": 5,
        "fragment_retries": 5,
        "extractor_args": {
            "youtube": {
                "player_client": ["android_vr", "tv", "web"],
            }
        },
    }


def cleanup_local_file(path: str):
    if path and os.path.exists(path):
        try:
            os.remove(path)
        except OSError:
            pass


def safe_filename(name: str) -> str:
    cleaned = re.sub(r"[^\w\s-]", "", name).strip()
    return cleaned[:80] or "video"


def update_job(job_id: str, **kwargs):
    with jobs_lock:
        job = download_jobs.get(job_id)
        if not job:
            return
        if "progress" in kwargs:
            kwargs["progress"] = max(job.get("progress", 0), min(100, int(kwargs["progress"])))
        job.update(kwargs)


def cleanup_job_later(job_id: str, delay: int = 300):
    def _remove():
        with jobs_lock:
            download_jobs.pop(job_id, None)

    t = threading.Timer(delay, _remove)
    t.daemon = True
    t.start()


def delete_file_and_record(record_id: str, storage_path: str):
    local_path = os.path.join(DOWNLOAD_DIR, os.path.basename(storage_path))
    cleanup_local_file(local_path)

    try:
        supabase.table("download_history").delete().eq("id", record_id).execute()
        print(f"[Cleanup OK] File {storage_path} & data Supabase {record_id} terhapus.")
    except Exception as e:
        print(f"[Cleanup DB Error] {record_id}: {e}")
    finally:
        with timer_lock:
            active_timers.pop(record_id, None)


def schedule_deletion(record_id: str, storage_path: str, delay_seconds: int):
    with timer_lock:
        old_timer = active_timers.pop(record_id, None)
        if old_timer:
            old_timer.cancel()

        timer = threading.Timer(
            delay_seconds,
            delete_file_and_record,
            args=(record_id, storage_path),
        )
        timer.daemon = True
        active_timers[record_id] = timer
        timer.start()


def mark_downloaded_and_schedule(record_id: str, storage_path: str):
    try:
        expires_at = (datetime.now(timezone.utc) + timedelta(seconds=DELETE_DELAY_SECONDS)).isoformat()
        supabase.table("download_history").update({
            "status": "downloaded",
            "expires_at": expires_at,
        }).eq("id", record_id).execute()
    except Exception as e:
        print(f"[Update Status Error] {record_id}: {e}")

    schedule_deletion(record_id, storage_path, DELETE_DELAY_SECONDS)


def run_download_job(job_id: str, url: str, format_id: str, audio_only: bool):
    record_id = str(uuid.uuid4())
    output_template = os.path.join(DOWNLOAD_DIR, f"{record_id}.%(ext)s")
    stream_state = {"index": 0}

    def progress_hook(d):
        status = d.get("status")
        if status == "downloading":
            total = d.get("total_bytes") or d.get("total_bytes_estimate") or 0
            downloaded = d.get("downloaded_bytes") or 0

            if total > 0:
                ratio = min(1.0, downloaded / total)
            elif d.get("fragment_count"):
                ratio = min(1.0, (d.get("fragment_index") or 0) / d["fragment_count"])
            else:
                ratio = None

            if ratio is not None:
                if audio_only:
                    pct = 10 + ratio * 75
                elif stream_state["index"] == 0:
                    pct = 10 + ratio * 60
                else:
                    pct = 70 + ratio * 18
                update_job(job_id, progress=pct, stage="Memproses audio dan video...")

        elif status == "finished":
            stream_state["index"] += 1
            next_pct = 88 if (audio_only or stream_state["index"] >= 2) else 70
            update_job(job_id, progress=next_pct, stage="Memproses audio dan video...")

    def postprocessor_hook(d):
        if d.get("status") in ("started", "processing"):
            update_job(job_id, progress=92, stage="Memproses audio dan video...")
        elif d.get("status") == "finished":
            update_job(job_id, progress=96, stage="Memproses audio dan video...")

    if audio_only:
        ydl_opts = {
            **base_ydl_opts(),
            "format": "bestaudio/best",
            "outtmpl": output_template,
            "postprocessors": [{
                "key": "FFmpegExtractAudio",
                "preferredcodec": "mp3",
                "preferredquality": "192",
            }],
            "progress_hooks": [progress_hook],
            "postprocessor_hooks": [postprocessor_hook],
        }
        expected_ext = "mp3"
    else:
        if format_id != "best":
            fmt = f"{format_id}+bestaudio/best"
        else:
            fmt = "bestvideo+bestaudio/best"

        ydl_opts = {
            **base_ydl_opts(),
            "format": fmt,
            "outtmpl": output_template,
            "merge_output_format": "mp4",
            "postprocessor_args": {
                "merger": ["-c:v", "copy", "-c:a", "aac", "-b:a", "192k"]
            },
            "progress_hooks": [progress_hook],
            "postprocessor_hooks": [postprocessor_hook],
        }
        expected_ext = "mp4"

    final_path = None
    try:
        update_job(job_id, progress=5, stage="Menghubungkan ke sumber video...")

        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(url, download=True)

        requested = info.get("requested_downloads") or []
        if requested and requested[0].get("filepath"):
            final_path = requested[0]["filepath"]

        if not final_path or not os.path.exists(final_path):
            matches = glob.glob(os.path.join(DOWNLOAD_DIR, f"{record_id}.*"))
            if matches:
                final_path = matches[0]

        if not final_path or not os.path.exists(final_path):
            raise RuntimeError("File hasil unduhan tidak ditemukan.")

        update_job(job_id, progress=98, stage="Memproses audio dan video...")

        file_size = os.path.getsize(final_path)
        actual_ext = os.path.splitext(final_path)[1].lstrip(".") or expected_ext
        title = info.get("title", "video")
        download_name = f"{safe_filename(title)}.{actual_ext}"
        storage_path = os.path.basename(final_path)
        file_url = f"/api/file/{record_id}"

        insert_res = supabase.table("download_history").insert({
            "id": record_id,
            "title": title,
            "filename": download_name,
            "storage_path": storage_path,
            "file_url": file_url,
            "file_size": file_size,
            "status": "ready",
        }).execute()

        record = insert_res.data[0]
        schedule_deletion(record_id, storage_path, FALLBACK_DELETE_SECONDS)

        update_job(
            job_id,
            status="done",
            progress=100,
            stage="Siap diunduh!",
            record=record,
        )
    except Exception as e:
        cleanup_local_file(final_path)
        update_job(job_id, status="error", error=clean_error(e), stage="Gagal memproses video.")
    finally:
        cleanup_job_later(job_id)


@app.get("/")
def serve_home():
    return FileResponse("index.html")


@app.get("/api/info")
def get_video_info(url: str = Query(...)):
    ydl_opts = base_ydl_opts()
    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(url, download=False)
            formats = []
            seen = set()

            for f in info.get("formats", []):
                height = f.get("height")
                ext = f.get("ext")
                protocol = f.get("protocol", "")
                if (
                    height
                    and ext in ("mp4", "webm")
                    and f.get("vcodec") != "none"
                    and "m3u8" not in protocol
                ):
                    label = f"{height}p ({ext})"
                    if label not in seen:
                        seen.add(label)
                        formats.append({
                            "format_id": f.get("format_id"),
                            "label": label,
                            "height": height,
                            "filesize": f.get("filesize") or f.get("filesize_approx"),
                        })

            formats.sort(key=lambda x: x["height"], reverse=True)
            return {
                "title": info.get("title"),
                "thumbnail": info.get("thumbnail"),
                "duration": info.get("duration"),
                "formats": formats,
            }
    except Exception as e:
        raise HTTPException(status_code=400, detail=clean_error(e))


@app.post("/api/download/start")
def start_download_job(
    url: str = Query(...),
    format_id: str = Query("best"),
    audio_only: bool = Query(False),
):
    job_id = str(uuid.uuid4())
    with jobs_lock:
        download_jobs[job_id] = {
            "status": "processing",
            "progress": 0,
            "stage": "Menghubungkan ke sumber video...",
            "record": None,
            "error": None,
        }

    worker = threading.Thread(
        target=run_download_job,
        args=(job_id, url, format_id, audio_only),
        daemon=True,
    )
    worker.start()

    return {"job_id": job_id}


@app.get("/api/progress/{job_id}")
def get_download_progress(job_id: str):
    with jobs_lock:
        job = download_jobs.get(job_id)
        if not job:
            raise HTTPException(status_code=404, detail="Proses unduhan tidak ditemukan.")
        return dict(job)


@app.get("/api/file/{record_id}")
def serve_downloaded_file(record_id: str, background_tasks: BackgroundTasks):
    res = supabase.table("download_history").select("*").eq("id", record_id).execute()
    if not res.data:
        raise HTTPException(status_code=404, detail="File tidak ditemukan atau sudah terhapus.")

    record = res.data[0]
    local_path = os.path.join(DOWNLOAD_DIR, os.path.basename(record["storage_path"]))

    if not os.path.exists(local_path):
        supabase.table("download_history").delete().eq("id", record_id).execute()
        raise HTTPException(status_code=404, detail="File sudah terhapus dari penyimpanan sementara.")

    ext = os.path.splitext(local_path)[1].lower()
    media_type = "audio/mpeg" if ext == ".mp3" else "video/mp4"

    # Timer 60 detik aktif otomatis setelah file selesai terkirim ke perangkat user
    background_tasks.add_task(mark_downloaded_and_schedule, record_id, record["storage_path"])

    return FileResponse(
        path=local_path,
        filename=record["filename"],
        media_type=media_type,
    )


@app.get("/api/history")
def get_history():
    res = (
        supabase.table("download_history")
        .select("id, title, filename, storage_path, file_url, file_size, status, created_at, expires_at")
        .order("created_at", desc=True)
        .execute()
    )

    valid_rows = []
    for row in res.data:
        local_path = os.path.join(DOWNLOAD_DIR, os.path.basename(row["storage_path"]))
        if os.path.exists(local_path):
            row.pop("storage_path", None)
            valid_rows.append(row)
        else:
            try:
                supabase.table("download_history").delete().eq("id", row["id"]).execute()
            except Exception:
                pass

    return valid_rows