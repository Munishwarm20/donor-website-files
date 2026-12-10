# LifeDrop Blood Donor Website

A separate, local Flask prototype for blood donor information and private donor registration. The existing hand gesture project is unchanged.

## Run on Windows

From the VS Code PowerShell terminal:

```powershell
cd "C:\Users\LENOVO\Downloads\AI-POWERED HAND GESTURE\blood_donor_site"
..\hand_gesture_controller\.venv\Scripts\python.exe app.py
```

Open <http://127.0.0.1:5001>. Keep the terminal running while you use the site. Registration records are stored in `instance\donors.sqlite3` on this computer and are not listed publicly.

To access it from another device on the same Wi-Fi, set `BLOOD_DONOR_HOST` to `0.0.0.0` before starting and use this computer's Wi-Fi IP with port `5001`. Windows Firewall may need to allow Python on the private network.

This is a demo, not a medical service. Registration does not confirm donor eligibility; refer to a licensed donation center. Do not expose this prototype to the public internet without appropriate privacy, security, and data-retention measures.
