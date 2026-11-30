import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeExamGrade,
  normalizeAnswerKeyIndex,
  normalizeStudentAnswerIndex,
  parseGradingApiResponse,
  sanitizeAnswersMap,
} from './examGrading';

test('normalize answer keys from numeric values and A-D labels',()=>{
  assert.equal(normalizeAnswerKeyIndex(0),0);
  assert.equal(normalizeAnswerKeyIndex(2),2);
  assert.equal(normalizeAnswerKeyIndex('1'),1);
  assert.equal(normalizeAnswerKeyIndex('A'),0);
  assert.equal(normalizeAnswerKeyIndex('d'),3);
  assert.equal(normalizeAnswerKeyIndex(null),null);
  assert.equal(normalizeAnswerKeyIndex(undefined),null);
  assert.equal(normalizeAnswerKeyIndex(''),null);
});

test('unanswered values are null and never mistaken for option A',()=>{
  assert.equal(normalizeStudentAnswerIndex(0),0);
  assert.equal(normalizeStudentAnswerIndex('0'),0);
  assert.equal(normalizeStudentAnswerIndex(null),null);
  assert.equal(normalizeStudentAnswerIndex(undefined),null);
  assert.equal(normalizeStudentAnswerIndex(''),null);
  assert.equal(normalizeStudentAnswerIndex(-1),null);
});

test('sanitize answer map removes invalid and null answers',()=>{
  assert.deepEqual(sanitizeAnswersMap({q1:0,q2:'2',q3:null,q4:-1,q5:undefined}),{q1:0,q2:2});
});

test('server grading helper computes score using package point weights',()=>{
  const result=computeExamGrade(['q1','q2','q3'],{q1:0,q2:2,q3:1},{
    q1:{answer:0,points:2},q2:{answer:2,points:3},q3:{answer:3,points:5},
  });
  assert.equal(result.score,5);
  assert.equal(result.total,10);
  assert.equal(result.percent,50);
  assert.equal(result.isPartial,false);
  assert.equal(result.hasNoKeys,false);
  assert.equal(result.gradingIssue,'');
});

test('missing answer keys produce partial grading status rather than exposing keys',()=>{
  const result=computeExamGrade(['q1','q2','q3','q4'],{q1:1,q2:0,q3:2,q4:3},{
    q1:{answer:1,points:1},q2:null,q3:{answer:2,points:1},
  });
  assert.equal(result.score,2);
  assert.equal(result.total,4);
  assert.equal(result.percent,50);
  assert.equal(result.gradedCount,2);
  assert.equal(result.missingCount,2);
  assert.equal(result.isPartial,true);
  assert.match(result.gradingIssue,/Nilai sementara/);
});

test('missing answer keys across all questions are handled safely',()=>{
  const result=computeExamGrade(['q1','q2'],{q1:0},{});
  assert.equal(result.score,0);
  assert.equal(result.total,2);
  assert.equal(result.percent,0);
  assert.equal(result.hasNoKeys,true);
  assert.match(result.gradingIssue,/Belum ada kunci jawaban/);
});

test('exam package weights override bank question weights',()=>{
  const result=computeExamGrade(['q1','q2'],{q1:0,q2:1},{
    q1:{answer:0,points:1},q2:{answer:0,points:1},
  },{q1:5,q2:15});
  assert.equal(result.score,5);
  assert.equal(result.total,20);
  assert.equal(result.percent,25);
});

test('parse grading response from server function, nested fields and no-key result',()=>{
  assert.deepEqual(parseGradingApiResponse({success:true,score:8,total:10,percent:80,gradingIssue:''}),{score:8,total:10,percent:80,gradingIssue:'',alreadyGraded:false});
  const nested=parseGradingApiResponse({success:true,data:{score:'3',total:'4',gradingIssue:'1 dari 5 soal belum memiliki kunci jawaban.'}});
  assert.equal(nested.score,3);assert.equal(nested.total,4);assert.equal(nested.percent,75);assert.match(nested.gradingIssue,/belum memiliki kunci/);
  const zero=parseGradingApiResponse({success:true,score:0,total:0,percent:0});
  assert.equal(zero.score,0);assert.equal(zero.total,0);assert.match(zero.gradingIssue,/Belum ada kunci jawaban/);
});
