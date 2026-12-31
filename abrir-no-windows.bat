@echo off
chcp 65001 >nul
title Sacolinha
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\windows.ps1"
pause
