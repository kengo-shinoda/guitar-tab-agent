from __future__ import annotations

import subprocess
import sys
from pathlib import Path

import pytest


FIXTURE_DIR = Path(__file__).parent / "fixtures" / "parity"
GENERATOR = FIXTURE_DIR / "generate_parity_fixtures.py"


def test_parity_fixtures_are_current(tmp_path: Path) -> None:
    committed_fixtures = sorted(FIXTURE_DIR.glob("*.json"))
    if not committed_fixtures:
        pytest.skip("parity fixtures are not present")

    output_dir = tmp_path / "parity"
    subprocess.run(
        [
            sys.executable,
            str(GENERATOR),
            "--output-dir",
            str(output_dir),
        ],
        check=True,
    )

    generated_fixtures = sorted(output_dir.glob("*.json"))
    assert [path.name for path in generated_fixtures] == [
        path.name for path in committed_fixtures
    ]
    for committed in committed_fixtures:
        generated = output_dir / committed.name
        assert generated.read_text(encoding="utf-8") == committed.read_text(
            encoding="utf-8"
        )
