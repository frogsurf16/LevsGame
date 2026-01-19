# Encoding Notes

Symptoms:
- Many comments and UI strings display as garbled text.

Likely Cause:
- Source files were saved in a legacy encoding (e.g., CP1251) but are being read as UTF-8.

Suggested Fix:
- Decide on UTF-8 as the project standard.
- Re-save source files in UTF-8 and verify UI labels.
- If needed, use a script or editor batch conversion.
