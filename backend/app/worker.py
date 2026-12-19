from celery import Celery

from app.config import get_settings

settings = get_settings()

celery_app = Celery("catalog", broker=settings.broker_url, backend=settings.result_backend)
celery_app.conf.update(
    task_default_queue="catalog",
    task_time_limit=60,
    task_soft_time_limit=50,
    broker_connection_retry_on_startup=False,
    task_always_eager=settings.celery_eager,
    task_eager_propagates=True,
    result_expires=300,
    timezone="UTC",
)
celery_app.conf.imports = ("app.tasks",)
