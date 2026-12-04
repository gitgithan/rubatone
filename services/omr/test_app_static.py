"""Static checks on app.py that need neither Modal nor FastAPI installed."""
import ast
from pathlib import Path

APP = ast.parse((Path(__file__).parent / "app.py").read_text())


def test_no_postponed_annotations():
    # FastAPI resolves handler annotations against module globals. With postponed
    # annotations, `request: Request` (imported inside web()) became a string FastAPI
    # could not resolve, so every POST failed with 422 "query.request: Field required".
    for node in APP.body:
        if isinstance(node, ast.ImportFrom) and node.module == "__future__":
            assert "annotations" not in {a.name for a in node.names}


def test_every_error_code_has_a_status():
    # Each envelope code the service can return maps to an HTTP status.
    errors = next(n for n in APP.body if isinstance(n, ast.Assign) and getattr(n.targets[0], "id", "") == "ERRORS")
    codes = {k.value for k in errors.value.keys}
    used = {n.args[0].value for n in ast.walk(APP)
            if isinstance(n, ast.Call) and getattr(n.func, "id", "") in {"envelope", "PipelineError"}
            and n.args and isinstance(n.args[0], ast.Constant)}
    assert used <= codes, used - codes


def test_upload_error_codes_have_a_status():
    import sys
    sys.path.insert(0, str(Path(__file__).parent))
    from pages import UPLOAD_ERRORS

    errors = next(n for n in APP.body if isinstance(n, ast.Assign) and getattr(n.targets[0], "id", "") == "ERRORS")
    codes = {k.value for k in errors.value.keys}
    assert {c.code for c in UPLOAD_ERRORS} <= codes
