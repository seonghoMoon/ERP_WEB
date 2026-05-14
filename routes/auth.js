'use strict';

const express = require('express');
const router = express.Router();
const { getPool, sql } = require('../config/db');

// POST /api/login
router.post('/login', async (req, res) => {
  const { userId, password } = req.body;

  if (!userId || !password) {
    return res.status(400).json({ success: false, message: '아이디와 비밀번호를 입력하세요.' });
  }

  try {
    const pool = await getPool();
    const result = await pool.request()
      .input('userId', sql.VarChar(10), userId)
      .input('password', sql.VarChar(10), password)
      .query(`
        SELECT Emp_No, Emp_Name, admin_or
        FROM dbo.SC_Employee
        WHERE Emp_No   = @userId
          AND password = @password
          AND (Operation_Code = '88' OR admin_or = 'Y')
      `);

    if (result.recordset.length === 0) {
      return res.status(401).json({ success: false, message: '아이디 또는 비밀번호가 올바르지 않거나 접근 권한이 없습니다.' });
    }

    const emp = result.recordset[0];
    const isAdmin = emp.admin_or === 'Y';

    req.session.empNo   = emp.Emp_No;
    req.session.empName = emp.Emp_Name;
    req.session.isAdmin = isAdmin;

    return res.json({
      success: true,
      empNo:   emp.Emp_No,
      empName: emp.Emp_Name,
      isAdmin
    });
  } catch (err) {
    console.error('로그인 오류:', err);
    return res.status(500).json({ success: false, message: '서버 오류가 발생했습니다.' });
  }
});

// POST /api/logout
router.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.json({ success: true });
  });
});

// GET /api/session — 현재 세션 정보 반환 (페이지 로드 시 인증 확인용)
router.get('/session', (req, res) => {
  if (!req.session || !req.session.empNo) {
    return res.status(401).json({ success: false });
  }
  res.json({
    success: true,
    empNo:   req.session.empNo,
    empName: req.session.empName,
    isAdmin: req.session.isAdmin
  });
});

module.exports = router;
