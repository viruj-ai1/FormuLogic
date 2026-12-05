"""Background jobs API router with progress tracking and cancellation."""

from typing import Any, Dict
from uuid import uuid4

from fastapi import APIRouter, BackgroundTasks, HTTPException

router = APIRouter()

_JOBS: Dict[str, Dict[str, Any]] = {}


def _run_job(job_id: str, task_type: str, payload: Dict[str, Any]) -> None:
    job = _JOBS.get(job_id)
    if not job or job["status"] == "cancelled":
        return
    job["status"] = "running"
    job["progress"] = 50
    if job["status"] == "cancelled":
        return
    job["status"] = "completed"
    job["progress"] = 100
    job["result"] = {"task_type": task_type, "echo": payload}


@router.post("/api/jobs", status_code=202)
def create_job(payload: Dict[str, Any], background_tasks: BackgroundTasks):
    job_id = uuid4().hex
    task_type = str(payload.get("task_type", "optimization"))
    _JOBS[job_id] = {
        "job_id": job_id,
        "task_type": task_type,
        "status": "queued",
        "progress": 0,
        "result": None,
    }
    background_tasks.add_task(_run_job, job_id, task_type, payload)
    return _JOBS[job_id]


@router.get("/api/jobs/{job_id}")
def get_job(job_id: str):
    job = _JOBS.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return job


@router.post("/api/jobs/{job_id}/cancel")
def cancel_job(job_id: str):
    job = _JOBS.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    job["status"] = "cancelled"
    return job
