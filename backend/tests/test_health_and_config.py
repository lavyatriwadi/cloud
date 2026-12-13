from __future__ import annotations

from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.database import create_db_engine
from app.main import create_app


def test_health_endpoint_ok(api_client: TestClient):
    resp = api_client.get("/api/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["api"] == "ok"
    assert body["database"] == "ok"
    assert "timestamp" in body


def test_config_endpoint_never_leaks_secrets(api_client: TestClient, test_settings: Settings):
    resp = api_client.get("/api/config")
    assert resp.status_code == 200
    raw = resp.text

    for secret in test_settings.secret_values():
        assert secret not in raw

    body = resp.json()
    assert body["jenkins"]["configured"] is True
    assert body["jenkins"]["callback_token_configured"] is True
    assert body["aws"]["ec2_configured"] is True
    assert body["aws"]["explicit_env_credentials_present"] is True
    assert body["policy"]["public_ssh_blocked"] is True


def test_targets_endpoint_reports_all_three_targets(api_client: TestClient):
    resp = api_client.get("/api/targets")
    assert resp.status_code == 200
    targets = resp.json()
    ids = [item["target_id"] for item in targets]
    assert ids == ["aws_ec2", "virtualbox", "aws_lambda"]
    assert all(item["status"] == "connected" for item in targets)


def test_unconfigured_settings_produce_safe_unconfigured_flags(tmp_path):
    settings = Settings(
        _env_file=None,
        database_url=f"sqlite:///{(tmp_path / 'empty.db').as_posix()}",
        jenkins_api_token="replace_me",
        jenkins_callback_token="replace_with_long_random_secret",
        aws_ec2_instance_id="",
        aws_security_group_id="",
        aws_lambda_function_name="",
        virtualbox_vm_name="",
    )
    engine = create_db_engine(settings.database_url)
    try:
        app = create_app()
        app.dependency_overrides[get_settings] = lambda: settings
        with TestClient(app) as client:
            cfg = client.get("/api/config").json()
            assert cfg["jenkins"]["configured"] is False
            assert cfg["jenkins"]["callback_token_configured"] is False
            assert cfg["aws"]["ec2_configured"] is False
            assert cfg["virtualbox"]["configured"] is False
    finally:
        engine.dispose()
