from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import PlainTextResponse
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.paper import Paper
from app.models.project import ProjectPaper, ResearchNote, ResearchProject
from app.models.query import ResearchQuery
from app.models.user import User
from app.schemas.api import CreateNoteRequest, CreateProjectRequest, SavePaperToProjectRequest
from app.services.report_export import export_project_json
from app.services.security import get_current_user, safe_filename

router = APIRouter(prefix="/api/projects", tags=["projects"])


@router.get("")
def list_projects(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    projects = (
        db.query(ResearchProject)
        .filter(ResearchProject.user_id == current_user.id)
        .order_by(ResearchProject.updated_at.desc())
        .all()
    )
    return [
        {
            "id": p.id,
            "title": p.title,
            "description": p.description,
            "query_count": len(p.queries),
            "paper_count": len(p.saved_papers),
            "note_count": len(p.notes),
            "created_at": p.created_at,
            "updated_at": p.updated_at,
        }
        for p in projects
    ]


@router.post("", status_code=status.HTTP_201_CREATED)
def create_project(
    payload: CreateProjectRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = ResearchProject(
        user_id=current_user.id,
        title=payload.title.strip(),
        description=payload.description.strip() if payload.description else None,
    )
    db.add(project)
    db.commit()
    db.refresh(project)
    return {
        "id": project.id,
        "title": project.title,
        "description": project.description,
        "created_at": project.created_at,
        "updated_at": project.updated_at,
    }


@router.get("/{project_id}")
def get_project(
    project_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = (
        db.query(ResearchProject)
        .filter(ResearchProject.id == project_id, ResearchProject.user_id == current_user.id)
        .first()
    )
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    return {
        "id": project.id,
        "title": project.title,
        "description": project.description,
        "created_at": project.created_at,
        "updated_at": project.updated_at,
        "queries": [
            {
                "id": q.id,
                "title": q.title,
                "intention": q.intention,
                "raw_input": q.raw_input,
                "status": q.status,
                "total_deduplicated": q.total_deduplicated,
                "total_verified_pdfs": q.total_verified_pdfs,
                "verification_method": q.verification_method,
                "created_at": q.created_at,
            }
            for q in sorted(project.queries, key=lambda x: x.created_at, reverse=True)
        ],
        "saved_papers": [
            {
                "id": sp.id,
                "paper_id": sp.paper.id,
                "query_id": sp.query_id,
                "title": sp.paper.title,
                "authors": [a.full_name for a in sp.paper.authors],
                "publication_year": sp.paper.publication_year,
                "journal": sp.paper.journal,
                "doi": sp.paper.doi,
                "access_status": sp.paper.access_status,
                "source_url": sp.paper.source_url,
                "notes": sp.notes,
                "added_at": sp.added_at,
                "citations": {
                    c.style: {
                        "parenthetical": c.parenthetical,
                        "narrative": c.narrative,
                        "reference_entry": c.reference_entry,
                    }
                    for c in sp.paper.citations
                },
                "has_annotated_pdf": bool(sp.paper.pdf_document and sp.paper.pdf_document.annotated_path),
            }
            for sp in project.saved_papers
        ],
        "notes": [
            {
                "id": n.id,
                "title": n.title,
                "content": n.content,
                "paper_id": n.paper_id,
                "created_at": n.created_at,
            }
            for n in project.notes
        ],
    }


@router.post("/{project_id}/papers", status_code=status.HTTP_201_CREATED)
def save_paper_to_project(
    project_id: str,
    payload: SavePaperToProjectRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = (
        db.query(ResearchProject)
        .filter(ResearchProject.id == project_id, ResearchProject.user_id == current_user.id)
        .first()
    )
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")
    paper = db.query(Paper).filter(Paper.id == payload.paper_id).first()
    if not paper:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Paper not found.")

    existing = (
        db.query(ProjectPaper)
        .filter(ProjectPaper.project_id == project.id, ProjectPaper.paper_id == paper.id)
        .first()
    )
    if existing:
        if payload.notes is not None:
            existing.notes = payload.notes
            db.commit()
        return {"id": existing.id, "status": "already_saved"}

    sp = ProjectPaper(
        project_id=project.id,
        paper_id=paper.id,
        query_id=payload.query_id,
        notes=payload.notes,
    )
    db.add(sp)
    db.commit()
    db.refresh(sp)
    return {"id": sp.id, "status": "saved"}


@router.delete("/{project_id}/papers/{paper_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_paper_from_project(
    project_id: str,
    paper_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = (
        db.query(ResearchProject)
        .filter(ResearchProject.id == project_id, ResearchProject.user_id == current_user.id)
        .first()
    )
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")
    sp = db.query(ProjectPaper).filter(ProjectPaper.project_id == project.id, ProjectPaper.paper_id == paper_id).first()
    if sp:
        db.delete(sp)
        db.commit()


@router.post("/{project_id}/attach-query/{query_id}")
def attach_query_to_project(
    project_id: str,
    query_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = (
        db.query(ResearchProject)
        .filter(ResearchProject.id == project_id, ResearchProject.user_id == current_user.id)
        .first()
    )
    query = (
        db.query(ResearchQuery)
        .filter(ResearchQuery.id == query_id, ResearchQuery.user_id == current_user.id)
        .first()
    )
    if not project or not query:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project or research query not found.")
    query.project_id = project.id
    db.commit()
    return {"status": "attached", "project_id": project.id, "query_id": query.id}


@router.post("/{project_id}/notes", status_code=status.HTTP_201_CREATED)
def add_note(
    project_id: str,
    payload: CreateNoteRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = (
        db.query(ResearchProject)
        .filter(ResearchProject.id == project_id, ResearchProject.user_id == current_user.id)
        .first()
    )
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")
    note = ResearchNote(
        project_id=project.id,
        paper_id=payload.paper_id,
        title=payload.title.strip() if payload.title else None,
        content=payload.content.strip(),
    )
    db.add(note)
    db.commit()
    db.refresh(note)
    return {"id": note.id, "title": note.title, "content": note.content, "created_at": note.created_at}


@router.delete("/{project_id}/notes/{note_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_note(
    project_id: str,
    note_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = (
        db.query(ResearchProject)
        .filter(ResearchProject.id == project_id, ResearchProject.user_id == current_user.id)
        .first()
    )
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")
    note = db.query(ResearchNote).filter(ResearchNote.id == note_id, ResearchNote.project_id == project.id).first()
    if note:
        db.delete(note)
        db.commit()


@router.get("/{project_id}/export")
def export_project(
    project_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = (
        db.query(ResearchProject)
        .filter(ResearchProject.id == project_id, ResearchProject.user_id == current_user.id)
        .first()
    )
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")
    slug = safe_filename(project.title, "project")
    return PlainTextResponse(
        export_project_json(db, project),
        media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="{slug}_export.json"'},
    )


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(
    project_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = (
        db.query(ResearchProject)
        .filter(ResearchProject.id == project_id, ResearchProject.user_id == current_user.id)
        .first()
    )
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")
    db.delete(project)
    db.commit()
