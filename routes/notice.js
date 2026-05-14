'use strict';

const express = require('express');
const router  = express.Router();
const path    = require('path');
const fs      = require('fs');
const multer  = require('multer');
const { getPool, sql } = require('../config/db');
const authCheck = require('../middleware/authCheck');

// 파일 업로드 설정
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.join(__dirname, '../uploads/notice'));
  },
  filename: (req, file, cb) => {
    const originalName = Buffer.from(file.originalname, 'latin1').toString('utf8');
    cb(null, `${Date.now()}_${originalName}`);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['.pdf', '.jpg', '.jpeg', '.png', '.gif'];
    const ext = path.extname(file.originalname).toLowerCase();
    allowed.includes(ext) ? cb(null, true) : cb(new Error('PDF, 이미지 파일만 첨부 가능합니다.'));
  }
});

// 관리자 전용 미들웨어
function adminCheck(req, res, next) {
  if (!req.session.isAdmin) {
    return res.status(403).json({ success: false, message: '관리자만 사용할 수 있습니다.' });
  }
  next();
}

router.use(authCheck);

// GET /api/notices — 공지사항 목록
router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request()
      .query(`
        SELECT Notice_Seq, Notice_Title, File_Name, File_Type, Use_Yn,
               CONVERT(varchar(10), Ins_Date_Time, 120) AS Ins_Date
        FROM dbo.WEB_Notice
        WHERE Use_Yn = 'Y'
        ORDER BY Notice_Seq DESC
      `);
    res.json({ success: true, data: result.recordset });
  } catch (err) {
    console.error('공지사항 목록 오류:', err);
    res.status(500).json({ success: false, message: '서버 오류가 발생했습니다.' });
  }
});

// GET /api/notices/file/:filename — 첨부파일 인라인 표시
// ※ /:seq 보다 먼저 등록해야 'file'이 seq로 파싱되지 않음
router.get('/file/:filename', (req, res) => {
  const filePath = path.join(__dirname, '../uploads/notice', req.params.filename);
  res.sendFile(filePath, (err) => {
    if (err) res.status(404).json({ success: false, message: '파일을 찾을 수 없습니다.' });
  });
});

// GET /api/notices/:seq — 공지사항 상세
router.get('/:seq', async (req, res) => {
  const seq = parseInt(req.params.seq, 10);
  if (isNaN(seq)) return res.status(400).json({ success: false, message: '잘못된 요청입니다.' });

  try {
    const pool = await getPool();
    const result = await pool.request()
      .input('seq', sql.Int, seq)
      .query(`
        SELECT Notice_Seq, Notice_Title, Notice_Content,
               File_Name, File_Path, File_Type,
               CONVERT(varchar(10), Ins_Date_Time, 120) AS Ins_Date
        FROM dbo.WEB_Notice
        WHERE Notice_Seq = @seq AND Use_Yn = 'Y'
      `);

    if (result.recordset.length === 0)
      return res.status(404).json({ success: false, message: '공지사항을 찾을 수 없습니다.' });

    res.json({ success: true, data: result.recordset[0] });
  } catch (err) {
    console.error('공지사항 상세 오류:', err);
    res.status(500).json({ success: false, message: '서버 오류가 발생했습니다.' });
  }
});

// POST /api/notices — 공지사항 등록 (관리자 전용)
router.post('/', adminCheck, upload.single('file'), async (req, res) => {
  const { title, content } = req.body;
  if (!title) return res.status(400).json({ success: false, message: '제목을 입력하세요.' });

  let fileName = null, filePath = null, fileType = null;
  if (req.file) {
    const originalName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
    fileName = originalName;
    filePath = req.file.filename;
    fileType = path.extname(originalName).replace('.', '').toLowerCase();
  }

  try {
    const pool = await getPool();
    await pool.request()
      .input('title',    sql.NVarChar(200),   title)
      .input('content',  sql.NVarChar(sql.MAX), content || null)
      .input('fileName', sql.NVarChar(200),   fileName)
      .input('filePath', sql.NVarChar(500),   filePath)
      .input('fileType', sql.VarChar(10),     fileType)
      .input('empNo',    sql.VarChar(10),     req.session.empNo)
      .query(`
        INSERT INTO dbo.WEB_Notice
          (Notice_Title, Notice_Content, File_Name, File_Path, File_Type, Use_Yn, Ins_Emp_No, Ins_Date_Time)
        VALUES
          (@title, @content, @fileName, @filePath, @fileType, 'Y', @empNo, GETDATE())
      `);

    res.json({ success: true, message: '공지사항이 등록되었습니다.' });
  } catch (err) {
    console.error('공지사항 등록 오류:', err);
    res.status(500).json({ success: false, message: '서버 오류가 발생했습니다.' });
  }
});

// DELETE /api/notices/:seq — 공지사항 삭제 (관리자 전용, 물리 삭제 대신 Use_Yn = 'N')
router.delete('/:seq', adminCheck, async (req, res) => {
  const seq = parseInt(req.params.seq, 10);
  if (isNaN(seq)) return res.status(400).json({ success: false, message: '잘못된 요청입니다.' });

  try {
    const pool = await getPool();

    const result = await pool.request()
      .input('seq',   sql.Int,         seq)
      .input('empNo', sql.VarChar(10), req.session.empNo)
      .query(`
        UPDATE dbo.WEB_Notice
        SET Use_Yn = 'N', Upd_Emp_No = @empNo, Upd_Date_Time = GETDATE()
        OUTPUT DELETED.File_Path
        WHERE Notice_Seq = @seq AND Use_Yn = 'Y'
      `);

    if (result.recordset.length === 0)
      return res.status(404).json({ success: false, message: '공지사항을 찾을 수 없습니다.' });

    const filePath = result.recordset[0].File_Path;
    if (filePath) {
      const absPath = path.join(__dirname, '../uploads/notice', filePath);
      fs.unlink(absPath, () => {});
    }

    res.json({ success: true, message: '공지사항이 삭제되었습니다.' });
  } catch (err) {
    console.error('공지사항 삭제 오류:', err);
    res.status(500).json({ success: false, message: '서버 오류가 발생했습니다.' });
  }
});

module.exports = router;
