// ==================================================================
// !! هام جدًا !!
// الصق هنا رابط الـ Web App الذي حصلت عليه بعد نشر الواجهة الخلفية
// ==================================================================
const API_URL = "https://script.google.com/macros/s/AKfycbz2snkRoh55VXqS_OA8t0WzZ7q2OBbjxA1VRjy4I3aJLOY7R1Xom-0A4Z3gisDyc9dfIw/exec";

// --- الحالة العامة للتطبيق ---
let state = {
  teacherName: '',
  studentName: '',
  studentClass: '',
  teacherData: {},
  availableTests: [],
  currentQuiz: null,
  currentQuestionIndex: 0,
  score: 0,
  currentReorderAnswer: []
};
// لا حاجة لمتغير currentAudio بعد الآن

// --- دالة مساعدة لإرسال الطلبات إلى الواجهة الخلفية ---
async function callApi(action, payload) {
  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      redirect: 'follow',
      body: JSON.stringify({ action, payload }),
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    });
    if (!response.ok) throw new Error(`Network response was not ok, status: ${response.status}`);
    const result = await response.json();
    if (result.status === 'error') throw new Error(result.message);
    return result.data;
  } catch (error) {
    console.error(`API call failed for action [${action}]:`, error);
    throw error;
  }
}

// --- دوال الواجهة ---
function showView(viewId) {
  document.querySelectorAll('.container > div').forEach(div => div.classList.add('hidden'));
  document.getElementById(viewId).classList.remove('hidden');
}

function showMessage(elementId, message, type) {
  const el = document.getElementById(elementId);
  el.textContent = message;
  el.className = `message ${type}`;
  el.classList.remove('hidden');
}

function logout() {
  state = { teacherName: '', studentName: '', studentClass: '', teacherData: {}, availableTests: [], currentQuiz: null, currentQuestionIndex: 0, score: 0, currentReorderAnswer: [] };
  document.querySelectorAll('input').forEach(i => i.value = '');
  // إيقاف أي كلام قد يكون قيد التشغيل عند الخروج
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
  showView('role-selection');
}

function showTab(tabId) {
  document.querySelectorAll('.tab-content').forEach(tc => tc.classList.add('hidden'));
  document.querySelectorAll('.tab-button').forEach(tb => tb.classList.remove('active'));
  document.getElementById(tabId).classList.remove('hidden');
  document.getElementById(`tab-btn-${tabId}`).classList.add('active');
}

// --- دوال منطق المعلم (تبقى كما هي) ---
async function login() {
  const name = document.getElementById('teacher-name').value;
  const code = document.getElementById('teacher-code').value;
  if (!name || !code) return showMessage('login-message', 'الرجاء إدخال الاسم والكود.', 'error');
  showMessage('login-message', 'جاري التحقق...', 'success');
  try {
    const isValid = await callApi('verifyTeacher', { name, code });
    if (isValid) {
      state.teacherName = name;
      document.getElementById('welcome-message').innerText = `أهلاً بك، ${name}`;
      showView('teacher-dashboard');
      await loadTeacherData();
    } else {
      showMessage('login-message', 'الاسم أو الكود غير صحيح.', 'error');
    }
  } catch (error) {
    showMessage('login-message', `فشل تسجيل الدخول: ${error.message}`, 'error');
  }
}

async function loadTeacherData() {
  try {
    const data = await callApi('getTeacherData', { teacherName: state.teacherName });
    state.teacherData = data;
    const testSelect = document.getElementById('test-to-reassign');
    const filterSelect = document.getElementById('test-filter');
    testSelect.innerHTML = '<option value="">اختر اختبارًا</option>';
    filterSelect.innerHTML = '<option value="all">كل الاختبارات</option>';
    data.tests.forEach(t => {
      testSelect.innerHTML += `<option value="${t.id}">اختبار ${t.id} (درس ${t.lesson})</option>`;
      filterSelect.innerHTML += `<option value="${t.id}">اختبار ${t.id} (درس ${t.lesson})</option>`;
    });
    displayResults(data.results);
  } catch (error) {
    console.error("Failed to load teacher data:", error);
  }
}

async function createTestHandler() {
  const details = {
    teacherName: state.teacherName,
    lessonNumber: document.getElementById('lesson-number').value,
    class: document.getElementById('class-name').value,
    questionCount: document.getElementById('question-count').value,
    difficulty: document.getElementById('difficulty').value,
    accent: document.getElementById('accent').value,
    startDate: document.getElementById('start-date').value,
    endDate: document.getElementById('end-date').value,
    questionTypes: {
      vocabulary: document.getElementById('type-vocab').checked,
      grammar: document.getElementById('type-grammar').checked,
      multipleChoice: document.getElementById('type-mc').checked,
      reorderWords: document.getElementById('type-reorder').checked,
      fillInTheBlank: document.getElementById('type-fill').checked,
    }
  };
  if (!details.lessonNumber || !details.class || !details.questionCount) return showMessage('test-creation-message', 'الرجاء ملء حقول الدرس والصف وعدد الأسئلة.', 'error');
  if (!details.questionTypes.vocabulary && !details.questionTypes.grammar) return showMessage('test-creation-message', 'يجب اختيار أسئلة المفردات أو القواعد على الأقل.', 'error');
  showMessage('test-creation-message', 'جاري الإنشاء...', 'success');
  try {
    const res = await callApi('createTest', details);
    showMessage('test-creation-message', res, 'success');
    await loadTeacherData();
  } catch (error) {
    showMessage('test-creation-message', `فشل إنشاء الاختبار: ${error.message}`, 'error');
  }
}

// ... (بقية دوال المعلم تبقى كما هي: reassignTestHandler, saveCustomQuestionHandler, filterResults, displayResults) ...
async function reassignTestHandler() {
  const details = { testId: document.getElementById('test-to-reassign').value, newClass: document.getElementById('new-class-name').value, startDate: document.getElementById('reassign-start-date').value, endDate: document.getElementById('reassign-end-date').value };
  if (!details.testId || !details.newClass) return showMessage('reassign-message', 'الرجاء اختيار اختبار وإدخال اسم الصف الجديد.', 'error');
  showMessage('reassign-message', 'جاري إعادة التعيين...', 'success');
  try {
    const res = await callApi('reassignTest', details);
    showMessage('reassign-message', res, 'success');
    await loadTeacherData();
  } catch (error) {
    showMessage('reassign-message', `حدث خطأ: ${error.message}`, 'error');
  }
}

async function saveCustomQuestionHandler() {
  const questionData = { teacherName: state.teacherName, lessonNumber: document.getElementById('cq-lesson-number').value, questionText: document.getElementById('cq-question-text').value, correctAnswer: document.getElementById('cq-correct-answer').value, wrongAnswer1: document.getElementById('cq-wrong-1').value, wrongAnswer2: document.getElementById('cq-wrong-2').value, wrongAnswer3: document.getElementById('cq-wrong-3').value };
  if (!questionData.lessonNumber || !questionData.questionText || !questionData.correctAnswer || !questionData.wrongAnswer1) return showMessage('cq-message', 'الرجاء ملء الحقول الإلزامية.', 'error');
  showMessage('cq-message', 'جاري الحفظ...', 'success');
  try {
    const res = await callApi('saveCustomQuestion', questionData);
    showMessage('cq-message', res, 'success');
    document.getElementById('custom-question').querySelectorAll('input').forEach(i => i.value = '');
  } catch (error) {
    showMessage('cq-message', `حدث خطأ: ${error.message}`, 'error');
  }
}

function filterResults() {
  const selectedTestId = document.getElementById('test-filter').value;
  const results = (selectedTestId === 'all') ? state.teacherData.results : state.teacherData.results.filter(r => r.testId === selectedTestId);
  displayResults(results);
}

function displayResults(results) {
  const tbody = document.getElementById('results-body');
  const noResultsMsg = document.getElementById('no-results-message');
  const table = document.getElementById('results-table');
  tbody.innerHTML = '';
  if (!results || results.length === 0) {
    noResultsMsg.textContent = 'لا توجد نتائج لعرضها.';
    noResultsMsg.classList.remove('hidden');
    table.classList.add('hidden');
  } else {
    noResultsMsg.classList.add('hidden');
    table.classList.remove('hidden');
    results.forEach(r => {
      const row = tbody.insertRow();
      row.innerHTML = `<td>${r.studentName}</td><td>${r.studentClass}</td><td>${r.testId}</td><td>${r.score}/${r.totalQuestions}</td><td>${r.date}</td>`;
    });
  }
}


// --- دوال منطق الطالب ---
async function findTests() {
  state.studentName = document.getElementById('student-name').value;
  state.studentClass = document.getElementById('student-class').value;
  if (!state.studentName || !state.studentClass) return showMessage('student-message', 'الرجاء إدخال الاسم والصف.', 'error');
  showMessage('student-message', 'جاري البحث عن اختبارات...', 'success');
  try {
    const tests = await callApi('getTestsForClass', { className: state.studentClass });
    document.getElementById('student-welcome').innerText = `أهلاً بك، ${state.studentName}`;
    const listEl = document.getElementById('tests-list');
    const noTestsMsg = document.getElementById('no-tests-message-student');
    listEl.innerHTML = '';
    if (tests.length === 0) {
      noTestsMsg.classList.remove('hidden');
    } else {
      noTestsMsg.classList.add('hidden');
      state.availableTests = tests;
      tests.forEach((test, i) => {
        const li = document.createElement('li');
        li.innerHTML = `<span><strong>الدرس ${test.lessonNumber}</strong> (${test.questions.length} سؤال) - بواسطة: ${test.teacherName}</span><button onclick="startQuiz(${i})">ابدأ الاختبار</button>`;
        listEl.appendChild(li);
      });
    }
    showView('student-dashboard');
  } catch (error) {
    showMessage('student-message', `فشل في جلب الاختبارات: ${error.message}`, 'error');
  }
}

// --- دوال منطق الاختبار ---
function startQuiz(testIndex) {
  state.currentQuiz = state.availableTests[testIndex];
  state.currentQuestionIndex = 0;
  state.score = 0;
  document.getElementById('quiz-title').innerText = `اختبار الدرس ${state.currentQuiz.lessonNumber}`;
  showView('quiz-view');
  displayQuestion();
}

function displayQuestion() {
  if (state.currentQuestionIndex >= state.currentQuiz.questions.length) return showFinalScore();
  
  const q = state.currentQuiz.questions[state.currentQuestionIndex];
  const promptEl = document.getElementById('question-prompt');
  const displayEl = document.getElementById('question-display');
  const wordsContainer = document.getElementById('words-container');
  const blankInput = document.getElementById('blank-answer-input');
  const audioContainer = document.getElementById('audio-container');
  const submitBtn = document.getElementById('submit-answer-btn');
  
  resetCurrentAnswer();
  document.getElementById('result-message').className = 'message hidden';
  promptEl.innerText = q.question;
  
  displayEl.classList.add('hidden');
  blankInput.classList.add('hidden');
  wordsContainer.classList.remove('hidden');
  audioContainer.classList.add('hidden');
  submitBtn.classList.remove('hidden');
  document.getElementById('reset-answer-btn').classList.add('hidden');

  if (q.type === 'fill_in_the_blank') {
    promptEl.innerText = 'املأ الفراغ في الجملة التالية:';
    displayEl.innerText = q.question;
    displayEl.classList.remove('hidden');
    blankInput.classList.remove('hidden');
    wordsContainer.classList.add('hidden');
  } else if (q.type === 'reorder_words') {
    promptEl.innerText = 'أعد ترتيب الكلمات لتكوين جملة صحيحة:';
    displayEl.classList.remove('hidden');
    document.getElementById('reset-answer-btn').classList.remove('hidden');
    q.question.forEach(word => {
      const btn = document.createElement('button');
      btn.className = 'word-btn';
      btn.textContent = word;
      btn.onclick = () => selectWord(btn);
      wordsContainer.appendChild(btn);
    });
  } else if (q.type === 'vocab_audio_to_ar') {
    audioContainer.classList.remove('hidden');
    audioContainer.innerHTML = `<div class="audio-play-btn" onclick="playQuestionAudio()"><i class="fas fa-volume-up"></i></div>`;
    // لا حاجة لإنشاء كائن Audio هنا بعد الآن
    submitBtn.classList.add('hidden');
    q.options.forEach(opt => {
      const btn = document.createElement('button');
      btn.className = 'word-btn';
      btn.textContent = opt;
      btn.onclick = () => selectOption(btn);
      wordsContainer.appendChild(btn);
    });
  } else if (q.type === 'vocab_scrambled_letters') {
    promptEl.innerText = q.question;
    displayEl.classList.remove('hidden');
    document.getElementById('reset-answer-btn').classList.remove('hidden');
    q.scrambled.forEach(letter => {
      const btn = document.createElement('button');
      btn.className = 'word-btn';
      btn.textContent = letter;
      btn.onclick = () => selectWord(btn);
      wordsContainer.appendChild(btn);
    });
  } else if (q.type === 'multiple_choice' || q.type === 'vocab_en_to_ar' || q.type === 'vocab_ar_to_en') {
    submitBtn.classList.add('hidden');
    q.options.forEach(opt => {
      const btn = document.createElement('button');
      btn.className = 'word-btn';
      btn.textContent = opt;
      btn.onclick = () => selectOption(btn);
      wordsContainer.appendChild(btn);
    });
  }
}

// --- الدالة الجديدة والمحورية لتشغيل الصوت ---
function playQuestionAudio() {
  if ('speechSynthesis' in window) {
    const q = state.currentQuiz.questions[state.currentQuestionIndex];
    const wordToSpeak = q.wordToSpeak;

    if (wordToSpeak) {
      // إيقاف أي نطق سابق قد يكون قيد التشغيل
      window.speechSynthesis.cancel();

      const utterance = new SpeechSynthesisUtterance(wordToSpeak);
      
      // تحديد اللهجة بناءً على اختيار المعلم (إذا أردنا ذلك مستقبلاً)
      // حاليًا سنستخدم لهجة أمريكية افتراضية
      utterance.lang = 'en-US'; 
      utterance.rate = 0.9; // إبطاء السرعة قليلاً لتكون أوضح

      window.speechSynthesis.speak(utterance);
    } else {
      alert("لا توجد كلمة محددة لهذا السؤال.");
    }
  } else {
    alert("عذرًا، متصفحك لا يدعم نطق الكلمات تلقائيًا.");
  }
}

function selectWord(btn) {
  if (btn.classList.contains('used')) return;
  btn.classList.add('used');
  state.currentReorderAnswer.push(btn.textContent);
  const qType = state.currentQuiz.questions[state.currentQuestionIndex].type;
  const separator = (qType === 'vocab_scrambled_letters') ? '' : ' ';
  document.getElementById('question-display').innerText = state.currentReorderAnswer.join(separator);
}

function selectOption(btn) {
  document.querySelectorAll('#words-container .word-btn').forEach(b => { b.disabled = true; b.style.cursor = 'not-allowed'; });
  btn.style.backgroundColor = '#0d6efd';
  submitAnswer(btn.textContent);
}

function resetCurrentAnswer() {
  state.currentReorderAnswer = [];
  document.getElementById('question-display').innerText = '';
  document.getElementById('words-container').innerHTML = '';
  document.getElementById('blank-answer-input').value = '';
  document.getElementById('audio-container').innerHTML = '';
  // لا حاجة للتعامل مع currentAudio بعد الآن
}

function submitAnswer(optionAnswer) {
  const q = state.currentQuiz.questions[state.currentQuestionIndex];
  let userAnswer, isCorrect;

  if (q.type === 'fill_in_the_blank') {
    userAnswer = document.getElementById('blank-answer-input').value.trim();
    isCorrect = userAnswer.toLowerCase() === q.answer.toLowerCase();
  } else if (q.type === 'reorder_words') {
    userAnswer = state.currentReorderAnswer.join(' ');
    const correctAnswer = q.answer.replace(/[\.\?]$/, '');
    isCorrect = userAnswer.toLowerCase() === correctAnswer.toLowerCase();
  } else if (q.type === 'vocab_scrambled_letters') {
    userAnswer = state.currentReorderAnswer.join('');
    isCorrect = userAnswer.toLowerCase() === q.answer.toLowerCase();
  } else if (q.type.startsWith('vocab_') || q.type === 'multiple_choice') {
    userAnswer = optionAnswer;
    isCorrect = userAnswer.toLowerCase() === q.answer.toLowerCase();
  }

  if (isCorrect) {
    state.score++;
    showMessage('result-message', 'إجابة صحيحة!', 'success');
  } else {
    showMessage('result-message', `إجابة خاطئة. الصحيح هو: ${q.answer}`, 'error');
  }

  document.getElementById('quiz-controls').classList.add('hidden');
  setTimeout(() => {
    state.currentQuestionIndex++;
    document.getElementById('quiz-controls').classList.remove('hidden');
    displayQuestion();
  }, 2000);
}
  
async function showFinalScore() {
  const quizContainer = document.getElementById('quiz-view');
  quizContainer.innerHTML = `<h2>انتهى الاختبار!</h2><p style="text-align:center; font-size: 1.2em;">نتيجتك النهائية هي:</p><p style="text-align:center; font-size: 2em; font-weight: bold;">${state.score} / ${state.currentQuiz.questions.length}</p><div id="save-result-message" class="message hidden"></div><button onclick="logout()" class="secondary">العودة إلى القائمة الرئيسية</button>`;
  const resultDetails = { studentName: state.studentName, studentClass: state.studentClass, testId: state.currentQuiz.testId, lessonNumber: state.currentQuiz.lessonNumber, score: state.score, totalQuestions: state.currentQuiz.questions.length };
  showMessage('save-result-message', 'جاري حفظ نتيجتك...', 'success');
  try {
    const res = await callApi('saveStudentResult', resultDetails);
    showMessage('save-result-message', res, 'success');
  } catch (error) {
    showMessage('save-result-message', `فشل حفظ النتيجة: ${error.message}`, 'error');
  }
}

// --- نقطة بداية التطبيق ---
document.addEventListener('DOMContentLoaded', () => {
  if (API_URL === "YOUR_GOOGLE_SCRIPT_WEB_APP_URL") {
    document.body.innerHTML = `<div class="container" style="text-align:center;"><h1 style="color: var(--danger-color);">خطأ في الإعداد</h1><p style="font-size: 1.2em;">الرجاء تعديل ملف <strong>script.js</strong> ووضع رابط الواجهة الخلفية (API) في متغير <strong>API_URL</strong>.</p></div>`;
  } else {
    showView('role-selection');
  }
});
