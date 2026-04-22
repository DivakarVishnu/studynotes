from flask import Flask, render_template, request, jsonify, session, redirect, url_for, send_file
from flask_sqlalchemy import SQLAlchemy
from werkzeug.security import generate_password_hash, check_password_hash
from werkzeug.utils import secure_filename
from datetime import datetime, date, timedelta
import os, json, base64, re
from functools import wraps

app = Flask(__name__)
app.config['SECRET_KEY'] = 'studynotes-secret-key-2024'
app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///studynotes.db'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
app.config['UPLOAD_FOLDER'] = os.path.join('static', 'images', 'uploads')
app.config['MAX_CONTENT_LENGTH'] = 16 * 1024 * 1024  # 16MB

ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg', 'gif', 'webp'}
os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)

db = SQLAlchemy(app)

# ─── Models ───────────────────────────────────────────────────────────────────

class User(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(80), unique=True, nullable=False)
    email = db.Column(db.String(120), unique=True, nullable=False)
    password = db.Column(db.String(200), nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    notes = db.relationship('Note', backref='author', lazy=True, cascade='all,delete')
    todos = db.relationship('Todo', backref='owner', lazy=True, cascade='all,delete')
    study_logs = db.relationship('StudyLog', backref='student', lazy=True, cascade='all,delete')

class Note(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    title = db.Column(db.String(200), nullable=False)
    content = db.Column(db.Text, nullable=False, default='')
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=False)
    tags = db.Column(db.String(300), default='')

class Todo(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    text = db.Column(db.String(500), nullable=False)
    completed = db.Column(db.Boolean, default=False)
    date = db.Column(db.Date, default=date.today)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

class StudyLog(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    date = db.Column(db.Date, default=date.today)
    duration = db.Column(db.Integer, default=0)  # minutes
    subject = db.Column(db.String(200), default='')
    notes = db.Column(db.Text, default='')
    user_id = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=False)

# ─── Helpers ──────────────────────────────────────────────────────────────────

def login_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        if 'user_id' not in session:
            return jsonify({'error': 'Unauthorized'}), 401
        return f(*args, **kwargs)
    return decorated

def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

def get_user():
    return User.query.get(session['user_id']) if 'user_id' in session else None

# ─── Auth Routes ──────────────────────────────────────────────────────────────

@app.route('/')
def index():
    if 'user_id' in session:
        return redirect(url_for('dashboard'))
    return redirect(url_for('login_page'))

@app.route('/login')
def login_page():
    if 'user_id' in session:
        return redirect(url_for('dashboard'))
    return render_template('auth.html')

@app.route('/dashboard')
def dashboard():
    if 'user_id' not in session:
        return redirect(url_for('login_page'))
    return render_template('app.html')

@app.route('/api/auth/signup', methods=['POST'])
def signup():
    data = request.get_json()
    username = data.get('username', '').strip()
    email = data.get('email', '').strip()
    password = data.get('password', '')
    if not username or not email or not password:
        return jsonify({'error': 'All fields required'}), 400
    if User.query.filter_by(email=email).first():
        return jsonify({'error': 'Email already registered'}), 409
    if User.query.filter_by(username=username).first():
        return jsonify({'error': 'Username taken'}), 409
    user = User(username=username, email=email,
                password=generate_password_hash(password))
    db.session.add(user)
    db.session.commit()
    session['user_id'] = user.id
    session['username'] = user.username
    return jsonify({'success': True, 'username': user.username})

@app.route('/api/auth/login', methods=['POST'])
def login():
    data = request.get_json()
    email = data.get('email', '').strip()
    password = data.get('password', '')
    user = User.query.filter_by(email=email).first()
    if not user or not check_password_hash(user.password, password):
        return jsonify({'error': 'Invalid credentials'}), 401
    session['user_id'] = user.id
    session['username'] = user.username
    return jsonify({'success': True, 'username': user.username})

@app.route('/api/auth/logout', methods=['POST'])
def logout():
    session.clear()
    return jsonify({'success': True})

@app.route('/api/auth/me')
def me():
    user = get_user()
    if not user:
        return jsonify({'error': 'Not logged in'}), 401
    return jsonify({'id': user.id, 'username': user.username, 'email': user.email,
                    'joined': user.created_at.strftime('%B %Y')})

# ─── Notes Routes ─────────────────────────────────────────────────────────────

@app.route('/api/notes', methods=['GET'])
@login_required
def get_notes():
    notes = Note.query.filter_by(user_id=session['user_id'])\
                      .order_by(Note.updated_at.desc()).all()
    return jsonify([{
        'id': n.id, 'title': n.title,
        'content': n.content, 'tags': n.tags,
        'created_at': n.created_at.strftime('%Y-%m-%d %H:%M'),
        'updated_at': n.updated_at.strftime('%Y-%m-%d %H:%M')
    } for n in notes])

@app.route('/api/notes', methods=['POST'])
@login_required
def create_note():
    data = request.get_json()
    note = Note(title=data.get('title', 'Untitled'),
                content=data.get('content', ''),
                tags=data.get('tags', ''),
                user_id=session['user_id'])
    db.session.add(note)
    db.session.commit()
    return jsonify({'id': note.id, 'title': note.title,
                    'created_at': note.created_at.strftime('%Y-%m-%d %H:%M'),
                    'updated_at': note.updated_at.strftime('%Y-%m-%d %H:%M')})

@app.route('/api/notes/<int:note_id>', methods=['PUT'])
@login_required
def update_note(note_id):
    note = Note.query.filter_by(id=note_id, user_id=session['user_id']).first_or_404()
    data = request.get_json()
    note.title = data.get('title', note.title)
    note.content = data.get('content', note.content)
    note.tags = data.get('tags', note.tags)
    note.updated_at = datetime.utcnow()
    db.session.commit()
    return jsonify({'success': True, 'updated_at': note.updated_at.strftime('%Y-%m-%d %H:%M')})

@app.route('/api/notes/<int:note_id>', methods=['DELETE'])
@login_required
def delete_note(note_id):
    note = Note.query.filter_by(id=note_id, user_id=session['user_id']).first_or_404()
    db.session.delete(note)
    db.session.commit()
    return jsonify({'success': True})

# ─── Image Upload ─────────────────────────────────────────────────────────────

@app.route('/api/upload-image', methods=['POST'])
@login_required
def upload_image():
    if 'image' not in request.files:
        return jsonify({'error': 'No file'}), 400
    file = request.files['image']
    if file and allowed_file(file.filename):
        ext = file.filename.rsplit('.', 1)[1].lower()
        filename = f"{session['user_id']}_{int(datetime.utcnow().timestamp())}.{ext}"
        filename = secure_filename(filename)
        filepath = os.path.join(app.config['UPLOAD_FOLDER'], filename)
        file.save(filepath)
        url = f"/static/images/uploads/{filename}"
        return jsonify({'url': url, 'filename': filename})
    return jsonify({'error': 'Invalid file type'}), 400

# ─── PDF Export ───────────────────────────────────────────────────────────────

@app.route('/api/notes/<int:note_id>/pdf')
@login_required
def export_pdf(note_id):
    note = Note.query.filter_by(id=note_id, user_id=session['user_id']).first_or_404()
    user = get_user()

    # Convert local image src paths to absolute file paths for WeasyPrint
    content = note.content
    base_url = request.host_url

    html_content = render_template('pdf_template.html',
                                   note=note, user=user,
                                   base_url=request.host_url)

    try:
        from weasyprint import HTML, CSS
        import tempfile

        pdf_bytes = HTML(string=html_content, base_url=request.host_url).write_pdf()

        import io
        pdf_io = io.BytesIO(pdf_bytes)
        safe_title = re.sub(r'[^\w\s-]', '', note.title).strip().replace(' ', '_')
        return send_file(pdf_io, mimetype='application/pdf',
                         as_attachment=True,
                         download_name=f"{safe_title}.pdf")
    except ImportError:
        return jsonify({'error': 'WeasyPrint not installed. Run: pip install weasyprint'}), 500
    except Exception as e:
        return jsonify({'error': str(e)}), 500

# ─── Todo Routes ──────────────────────────────────────────────────────────────

@app.route('/api/todos', methods=['GET'])
@login_required
def get_todos():
    target = request.args.get('date', date.today().isoformat())
    try:
        target_date = date.fromisoformat(target)
    except:
        target_date = date.today()
    todos = Todo.query.filter_by(user_id=session['user_id'], date=target_date)\
                      .order_by(Todo.created_at).all()
    return jsonify([{
        'id': t.id, 'text': t.text,
        'completed': t.completed,
        'date': t.date.isoformat()
    } for t in todos])

@app.route('/api/todos', methods=['POST'])
@login_required
def create_todo():
    data = request.get_json()
    todo = Todo(text=data.get('text', ''),
                date=date.fromisoformat(data.get('date', date.today().isoformat())),
                user_id=session['user_id'])
    db.session.add(todo)
    db.session.commit()
    return jsonify({'id': todo.id, 'text': todo.text,
                    'completed': todo.completed, 'date': todo.date.isoformat()})

@app.route('/api/todos/<int:todo_id>', methods=['PUT'])
@login_required
def update_todo(todo_id):
    todo = Todo.query.filter_by(id=todo_id, user_id=session['user_id']).first_or_404()
    data = request.get_json()
    if 'completed' in data:
        todo.completed = data['completed']
    if 'text' in data:
        todo.text = data['text']
    db.session.commit()
    return jsonify({'success': True})

@app.route('/api/todos/<int:todo_id>', methods=['DELETE'])
@login_required
def delete_todo(todo_id):
    todo = Todo.query.filter_by(id=todo_id, user_id=session['user_id']).first_or_404()
    db.session.delete(todo)
    db.session.commit()
    return jsonify({'success': True})

# ─── Study Log Routes ─────────────────────────────────────────────────────────

@app.route('/api/study-logs', methods=['GET'])
@login_required
def get_study_logs():
    logs = StudyLog.query.filter_by(user_id=session['user_id'])\
                         .order_by(StudyLog.date.desc()).limit(30).all()
    return jsonify([{
        'id': l.id, 'date': l.date.isoformat(),
        'duration': l.duration, 'subject': l.subject, 'notes': l.notes
    } for l in logs])

@app.route('/api/study-logs', methods=['POST'])
@login_required
def create_study_log():
    data = request.get_json()
    log = StudyLog(date=date.fromisoformat(data.get('date', date.today().isoformat())),
                   duration=int(data.get('duration', 0)),
                   subject=data.get('subject', ''),
                   notes=data.get('notes', ''),
                   user_id=session['user_id'])
    db.session.add(log)
    db.session.commit()
    return jsonify({'id': log.id, 'success': True})

@app.route('/api/study-logs/<int:log_id>', methods=['DELETE'])
@login_required
def delete_study_log(log_id):
    log = StudyLog.query.filter_by(id=log_id, user_id=session['user_id']).first_or_404()
    db.session.delete(log)
    db.session.commit()
    return jsonify({'success': True})

# ─── Dashboard Stats ──────────────────────────────────────────────────────────

@app.route('/api/dashboard/stats')
@login_required
def dashboard_stats():
    uid = session['user_id']
    total_notes = Note.query.filter_by(user_id=uid).count()

    today = date.today()
    todos_today = Todo.query.filter_by(user_id=uid, date=today).all()
    completed_today = sum(1 for t in todos_today if t.completed)
    total_today = len(todos_today)

    # Streak calculation
    streak = 0
    check_date = today
    while True:
        log = StudyLog.query.filter_by(user_id=uid, date=check_date).first()
        if log and log.duration > 0:
            streak += 1
            check_date -= timedelta(days=1)
        else:
            break

    # Total study time (last 30 days)
    thirty_ago = today - timedelta(days=30)
    logs = StudyLog.query.filter(StudyLog.user_id == uid,
                                  StudyLog.date >= thirty_ago).all()
    total_minutes = sum(l.duration for l in logs)

    # Weekly study data for chart
    weekly = []
    for i in range(6, -1, -1):
        d = today - timedelta(days=i)
        day_logs = StudyLog.query.filter_by(user_id=uid, date=d).all()
        mins = sum(l.duration for l in day_logs)
        weekly.append({'day': d.strftime('%a'), 'minutes': mins})

    return jsonify({
        'total_notes': total_notes,
        'completed_today': completed_today,
        'total_today': total_today,
        'streak': streak,
        'total_study_hours': round(total_minutes / 60, 1),
        'weekly_data': weekly
    })

# ─── AI Routes ────────────────────────────────────────────────────────────────

@app.route('/api/ai/chat', methods=['POST'])
@login_required
def ai_chat():
    data = request.get_json()
    action = data.get('action', 'chat')
    content = data.get('content', '')
    api_key = data.get('api_key', '')

    if not api_key:
        return jsonify({'error': 'API key required. Enter your Anthropic API key in Settings.'}), 400

    import urllib.request
    import urllib.error

    system_prompts = {
        'summarize': 'You are a study assistant. Summarize the given notes concisely in bullet points. Keep it clear and structured.',
        'improve': 'You are a study coach. Analyze the study notes and suggest 3-5 specific improvements for better learning and retention.',
        'generate': 'You are a note-taking expert. Generate concise, well-structured study notes from the given content. Use headings and bullet points.',
        'chat': 'You are a helpful study assistant for a notes application. Help users with their studies, answer questions about their notes, and provide learning tips.'
    }

    messages = [{'role': 'user', 'content': content}]
    if action == 'chat':
        history = data.get('history', [])
        messages = history + [{'role': 'user', 'content': content}]

    payload = json.dumps({
        'model': 'claude-sonnet-4-20250514',
        'max_tokens': 1024,
        'system': system_prompts.get(action, system_prompts['chat']),
        'messages': messages
    }).encode('utf-8')

    req = urllib.request.Request(
        'https://api.anthropic.com/v1/messages',
        data=payload,
        headers={
            'Content-Type': 'application/json',
            'x-api-key': api_key,
            'anthropic-version': '2023-06-01'
        },
        method='POST'
    )

    try:
        with urllib.request.urlopen(req) as response:
            result = json.loads(response.read().decode('utf-8'))
            reply = result['content'][0]['text']
            return jsonify({'reply': reply})
    except urllib.error.HTTPError as e:
        error_body = json.loads(e.read().decode('utf-8'))
        return jsonify({'error': error_body.get('error', {}).get('message', 'API error')}), 400
    except Exception as e:
        return jsonify({'error': str(e)}), 500

# ─── Init & Run ───────────────────────────────────────────────────────────────

# REPLACE WITH THIS:
with app.app_context():
    db.create_all()

if __name__ == '__main__':
    import os
    port = int(os.environ.get('PORT', 5000))
    app.run(debug=False, host='0.0.0.0', port=port)
