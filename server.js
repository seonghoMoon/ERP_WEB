'use strict';

const express = require('express');
const session = require('express-session');
const path = require('path');

const authRouter = require('./routes/auth');
const noticeRouter = require('./routes/notice');
const itemRouter = require('./routes/item');
const planRouter = require('./routes/plan');

const app = express();
const PORT = process.env.PORT || 3000;

// 미들웨어
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// 세션 설정
app.use(session({
  secret: 'seoulSanjeon_secret_key_2024',
  resave: false,
  saveUninitialized: false,
  rolling: true,          // 요청마다 만료 시간 갱신
  cookie: {
    httpOnly: true,
    maxAge: 1000 * 60 * 30  // 30분 미사용 시 만료
  }
}));

// 라우터
app.use('/api', authRouter);
app.use('/api/notices', noticeRouter);
app.use('/api/items', itemRouter);
app.use('/api/plans', planRouter);

// 루트 → 로그인 페이지로 리다이렉트
app.get('/', (req, res) => {
  res.redirect('/login.html');
});

// 전역 에러 핸들러
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ success: false, message: '서버 오류가 발생했습니다.' });
});

app.listen(PORT, () => {
  console.log(`서울산전 납품계획 포털 서버 실행 중: http://localhost:${PORT}`);
});
