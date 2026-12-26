"""FastAPI router for YOLOv8n + OpenCV Vision Monitor endpoints."""

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.api.dependencies import require_roles
from app.schemas.auth import UserRole
from app.schemas.vision import (
    VisionFrameResponse,
    VisionImageRequest,
    VisionImageResponse,
    VisionStatusResponse,
)
from app.vision.camera_manager import (
    CameraUnavailableError,
    camera_manager,
    detect_from_base64_image,
)

router = APIRouter(prefix="/api/v1/vision", tags=["vision"])


@router.get("/status", response_model=VisionStatusResponse)
async def get_vision_status(
    _: object = Depends(require_roles(UserRole.RECEPTIONIST, UserRole.DOCTOR)),
) -> VisionStatusResponse:
    """Return whether the webcam is active and the latest person count."""
    return VisionStatusResponse(**camera_manager.status())


@router.post("/start", response_model=VisionStatusResponse)
async def start_vision_camera(
    camera_index: int = Query(default=0, ge=0, le=10),
    _: object = Depends(require_roles(UserRole.RECEPTIONIST, UserRole.DOCTOR)),
) -> VisionStatusResponse:
    """Start OpenCV webcam capture and person detection."""
    try:
        return VisionStatusResponse(**camera_manager.start(camera_index=camera_index))
    except CameraUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc


@router.post("/stop", response_model=VisionStatusResponse)
async def stop_vision_camera(
    _: object = Depends(require_roles(UserRole.RECEPTIONIST, UserRole.DOCTOR)),
) -> VisionStatusResponse:
    """Stop OpenCV webcam capture and release the camera device."""
    return VisionStatusResponse(**camera_manager.stop())


@router.get("/frame", response_model=VisionFrameResponse)
async def get_vision_frame(
    _: object = Depends(require_roles(UserRole.RECEPTIONIST, UserRole.DOCTOR)),
) -> VisionFrameResponse:
    """Return the latest annotated JPEG frame and detection list."""
    return VisionFrameResponse(**camera_manager.latest_frame())


@router.post("/detect-image", response_model=VisionImageResponse)
async def detect_persons_in_image(
    payload: VisionImageRequest,
    _: object = Depends(require_roles(UserRole.RECEPTIONIST, UserRole.DOCTOR)),
) -> VisionImageResponse:
    """Run YOLOv8n person detection on a single uploaded image."""
    try:
        result = detect_from_base64_image(payload.image_base64)
        return VisionImageResponse(**result)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Vision detection failed.",
        ) from exc
