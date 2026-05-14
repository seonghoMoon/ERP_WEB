'use strict';

function authCheck(req, res, next) {
  if (!req.session || !req.session.empNo) {
    return res.status(401).json({ success: false, message: '로그인이 필요합니다.' });
  }
  next();
}

module.exports = authCheck;
