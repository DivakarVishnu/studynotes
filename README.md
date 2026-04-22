# 📚 StudyNotes — Setup Guide

A full-stack Notes + Study Tracker app with AI assistance powered by Claude.

---

## 📁 Project Structure

```
studynotes/
├── app.py                        # Flask backend (all routes & models)
├── requirements.txt              # Python dependencies
├── instance/
│   └── studynotes.db             # SQLite database (auto-created)
├── static/
│   ├── css/
│   │   └── app.css               # All styles (dark/light theme)
│   ├── js/
│   │   └── app.js                # All frontend logic
│   └── images/
│       └── uploads/              # User-uploaded images stored here
└── templates/
    ├── auth.html                 # Login / Signup page
    ├── app.html                  # Main application shell
    └── pdf_template.html         # PDF export template
```

---

## ⚡ Quick Start

### Step 1 — Install Python (3.8+)
Make sure Python 3.8 or higher is installed:
```bash
python --version
```

### Step 2 — Create a virtual environment
```bash
cd studynotes
python -m venv venv
```

Activate it:
- **Windows:** `venv\Scripts\activate`
- **Mac/Linux:** `source venv/bin/activate`

### Step 3 — Install dependencies
```bash
pip install -r requirements.txt
```

> **Note on WeasyPrint:** On some systems you may need system libraries.
> - **Ubuntu/Debian:** `sudo apt install libpango-1.0-0 libcairo2 libgdk-pixbuf2.0-0`
> - **Mac:** `brew install pango cairo libffi`
> - **Windows:** Install GTK3 runtime from https://github.com/tschoonj/GTK-for-Windows-Runtime-Environment-Installer

### Step 4 — Run the app
```bash
python app.py
```

Visit: **http://localhost:5000**

---

## 🤖 AI Assistant Setup

1. Go to **http://console.anthropic.com** and create a free account
2. Generate an API key (starts with `sk-ant-...`)
3. In the app, click **Settings** in the sidebar
4. Paste your API key and click **Save Key**

The key is stored in your browser's localStorage (never sent to any server except Anthropic's API directly).

---

## 🖼️ How Images Work

1. In the note editor, click the **🖼️** toolbar button
2. Choose an image from your computer
3. The image is uploaded to `static/images/uploads/` on the server
4. It's embedded in the note as an `<img>` tag with a local URL
5. Images appear in notes AND in exported PDFs automatically

---

## 📄 How PDF Export Works

1. Open a note in the editor
2. Click **📄** (top right of editor)
3. The app:
   - Renders the note's HTML into `pdf_template.html`
   - Passes it to **WeasyPrint** which converts HTML+CSS → PDF
   - Sends the PDF as a download
4. The PDF includes:
   - Gradient header with note title & metadata
   - All formatted content (headings, lists, bold, italic)
   - All embedded images
   - Clean margins and readable fonts

---

## 🗂️ Database Schema

- **User** — id, username, email, password_hash, created_at
- **Note** — id, title, content (HTML), tags, created_at, updated_at, user_id
- **Todo** — id, text, completed, date, user_id, created_at
- **StudyLog** — id, date, duration (minutes), subject, notes, user_id

The SQLite database is auto-created at `instance/studynotes.db` on first run.

---

## 🚀 Hackathon Improvement Ideas

1. **Pomodoro Timer** — Built-in focus timer that auto-logs study sessions
2. **Flashcard Generator** — AI generates flashcards from notes
3. **Collaborative Notes** — Share notes via link
4. **Voice Notes** — Record and transcribe audio notes
5. **Export to Markdown/Docx** — Multiple export formats
6. **Note Search** — Full-text search across all notes
7. **Study Calendar** — Visual calendar view of study history
8. **Spaced Repetition** — AI schedules review of old notes
9. **Mind Maps** — Visual note linking
10. **Progress Analytics** — Charts for subjects, time trends

---

## 🌐 Deployment Options

### Option 1: Railway (Easiest — Free tier)
```bash
pip install gunicorn
echo "web: gunicorn app:app" > Procfile
# Push to GitHub, connect Railway to your repo
```

### Option 2: Render.com (Free tier)
- Connect GitHub repo
- Build command: `pip install -r requirements.txt`
- Start command: `gunicorn app:app`

### Option 3: VPS (DigitalOcean/Linode)
```bash
gunicorn -w 4 -b 0.0.0.0:5000 app:app
# Put Nginx in front as reverse proxy
```

### Option 4: Docker
```dockerfile
FROM python:3.11-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt
COPY . .
CMD ["gunicorn", "-w", "2", "-b", "0.0.0.0:5000", "app:app"]
```

---

## 🔑 Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl+S` | Save current note |
| `Escape` | Close note editor |
| `Enter` (in todo input) | Add todo |

---

## 📝 License

MIT — Free to use, modify, and deploy.
