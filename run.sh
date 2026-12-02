#!/usr/bin/env bash
cd "$(dirname "$0")"
python3 -m pip install -q -r backend/requirements.txt
python3 backend/main.py
