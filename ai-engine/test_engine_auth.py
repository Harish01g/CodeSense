import os
import unittest
from unittest.mock import patch

os.environ["PYTHON_DOTENV_DISABLED"] = "1"

from fastapi import HTTPException
from main import require_engine_token


class EngineAuthenticationTests(unittest.TestCase):
    def test_production_requires_a_configured_token(self):
        with patch.dict(os.environ, {"APP_ENV": "production", "AI_ENGINE_TOKEN": ""}):
            with self.assertRaises(HTTPException) as error:
                require_engine_token(None)
            self.assertEqual(error.exception.status_code, 503)

    def test_configured_token_is_required(self):
        with patch.dict(os.environ, {"APP_ENV": "production", "AI_ENGINE_TOKEN": "test-only-token"}):
            with self.assertRaises(HTTPException) as error:
                require_engine_token("wrong")
            self.assertEqual(error.exception.status_code, 401)
            self.assertIsNone(require_engine_token("test-only-token"))

    def test_local_development_can_run_without_a_token(self):
        with patch.dict(os.environ, {"APP_ENV": "development", "AI_ENGINE_TOKEN": ""}):
            self.assertIsNone(require_engine_token(None))


if __name__ == "__main__":
    unittest.main()
