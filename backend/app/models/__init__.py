from app.database import Base
from app.models.user import User
from app.models.project import ResearchProject, SavedSearch, ResearchNote, ProjectPaper
from app.models.query import ResearchQuery, SearchConfiguration, Claim, QueryPaperMatch
from app.models.paper import AcademicProvider, Paper, PaperAuthor
from app.models.evidence import EvidencePassage, EvidenceVerification, Citation
from app.models.pdf import PDFDocument, PDFAnnotation

__all__ = [
    "Base",
    "User",
    "ResearchProject",
    "SavedSearch",
    "ResearchNote",
    "ProjectPaper",
    "ResearchQuery",
    "SearchConfiguration",
    "Claim",
    "QueryPaperMatch",
    "AcademicProvider",
    "Paper",
    "PaperAuthor",
    "EvidencePassage",
    "EvidenceVerification",
    "Citation",
    "PDFDocument",
    "PDFAnnotation",
]
