import logging
import os
import threading
import warnings
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Callable

import joblib
import xgboost as xgb

logger = logging.getLogger("fraud.models")


@dataclass
class ModelState:
    name: str
    path: str
    loaded: bool = False
    error: str | None = None
    loaded_at: str | None = None
    size_kb: float | None = None


class ModelRegistry:
    def __init__(self, models_dir: str):
        self.models_dir = models_dir
        self._lock = threading.RLock()
        self.iso_forest: Any = None
        self.graph_bundle: Any = None
        self.xgb_model: Any = None
        self.states: dict[str, ModelState] = {}

    def _safe_load(self, name: str, filename: str, loader: Callable[[str], Any]) -> Any:
        path = os.path.join(self.models_dir, filename)
        state = ModelState(name=name, path=path)
        try:
            with warnings.catch_warnings(record=True) as caught:
                warnings.simplefilter("always")
                model = loader(path)
            for warning in caught:
                logger.warning(
                    "model_load_warning name=%s path=%s warning=%s",
                    name, path, str(warning.message),
                )
            state.loaded = True
            state.loaded_at = datetime.utcnow().isoformat()
            if os.path.exists(path):
                state.size_kb = round(os.stat(path).st_size / 1024, 1)
            logger.info("model_loaded name=%s path=%s", name, path)
            return model, state
        except Exception as exc:
            state.loaded = False
            state.error = str(exc)
            logger.error("model_load_failed name=%s path=%s error=%s", name, path, exc, exc_info=True)
            return None, state

    @staticmethod
    def _load_xgb(path: str):
        model = xgb.XGBClassifier()
        model.load_model(path)
        return model

    def load_all(self) -> None:
        logger.info("model_registry_load_started")
        iso, iso_state = self._safe_load("isolation_forest", "isolation_forest.pkl", joblib.load)
        graph, graph_state = self._safe_load("graph_model", "graph_model.pkl", joblib.load)
        xgb_model, xgb_state = self._safe_load("xgboost", "xgboost_fraud.json", self._load_xgb)
        _, preprocessor_state = self._safe_load("preprocessor", "preprocessor.pkl", joblib.load)

        with self._lock:
            self.iso_forest = iso
            self.graph_bundle = graph
            self.xgb_model = xgb_model
            self.states = {
                "isolation_forest": iso_state,
                "graph_model": graph_state,
                "xgboost": xgb_state,
                "preprocessor": preprocessor_state,
            }
        logger.info("model_registry_load_completed degraded=%s", self.is_degraded())

    def is_degraded(self) -> bool:
        with self._lock:
            required = ("isolation_forest", "graph_model", "xgboost")
            return any(not self.states.get(name, ModelState(name, "")).loaded for name in required)

    def health(self) -> dict:
        with self._lock:
            return {
                name: {
                    "loaded": state.loaded,
                    "path": state.path,
                    "size_kb": state.size_kb,
                    "loaded_at": state.loaded_at,
                    "error": state.error,
                }
                for name, state in self.states.items()
            }

    def get_graph_parts(self):
        with self._lock:
            if not self.graph_bundle:
                return None
            return self.graph_bundle

    def get_xgb(self):
        with self._lock:
            return self.xgb_model

    def get_iso(self):
        with self._lock:
            return self.iso_forest
