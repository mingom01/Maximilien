@echo off
cd /d %~dp0
start http://localhost:8290
node server.js
