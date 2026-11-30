import { supabase, SIMPATIK_TABLES } from './supabase';
import type { Student, Teacher } from '../types';

type DbRow = Record<string, any>;
const asText = (value: unknown) => value == null ? '' : String(value);
const classLabel = (row: DbRow) => row?.nama || row?.tingkat || '';

export async function loadSupabaseMasterData() {
  const [studentsRes, teachersRes, classesRes, subjectsRes, extrasRes, settingsRes, yearsRes, groupsRes] = await Promise.all([
    supabase.from(SIMPATIK_TABLES.students).select('*,kelas(nama,tingkat)'),
    supabase.from(SIMPATIK_TABLES.teachers).select('*'),
    supabase.from(SIMPATIK_TABLES.classes).select('*').order('tingkat'),
    supabase.from(SIMPATIK_TABLES.subjects).select('*').order('nama'),
    supabase.from(SIMPATIK_TABLES.extracurriculars).select('*').order('nama'),
    supabase.from(SIMPATIK_TABLES.schoolSettings).select('*').limit(1),
    supabase.from(SIMPATIK_TABLES.academicYears).select('*').order('mulai',{ascending:false}),
    supabase.from(SIMPATIK_TABLES.classGroups).select('*,kelas(nama,tingkat),tahun_ajaran(nama)'),
  ]);
  const errors = [studentsRes,teachersRes,classesRes,subjectsRes,extrasRes,settingsRes,yearsRes,groupsRes].filter(r=>r.error).map(r=>r.error!.message);
  if (errors.length) throw new Error('Supabase master-data read failed: '+errors.join('; '));
  const students: Student[] = (studentsRes.data||[]).map((r:DbRow)=>({
    id:asText(r.id), nis:asText(r.nis), nisn:asText(r.nisn), name:asText(r.nama),
    gender:r.jenis_kelamin==='Laki-laki'?'L':r.jenis_kelamin==='Perempuan'?'P':r.jenis_kelamin,
    className:classLabel(r.kelas), status:r.status, parentPhone:asText(r.no_hp_wali||r.no_hp), parentName:asText(r.nama_wali||r.nama_ayah)
  }));
  const teachers: Teacher[] = (teachersRes.data||[]).map((r:DbRow)=>({
    id:asText(r.id), nip:asText(r.nip), name:asText(r.nama_lengkap), email:asText(r.email),
    role:r.peran||'guru', subject:asText(r.bidang), assignedClass:asText(r.kelas_diampu), status:r.status==='Aktif'?'Aktif':'Cuti'
  }));
  return {
    students, teachers,
    classes:(classesRes.data||[]).map((r:DbRow)=>asText(r.nama||r.tingkat)).filter(Boolean),
    subjects:(subjectsRes.data||[]).map((r:DbRow)=>asText(r.nama)).filter(Boolean),
    extracurriculars:(extrasRes.data||[]).map((r:DbRow)=>asText(r.nama)).filter(Boolean),
    classGroups:groupsRes.data||[], academicYears:yearsRes.data||[],
    settings:settingsRes.data?.[0]||null
  };
}

export async function saveSupabaseStudent(student: Omit<Student,'id'> & {id?:string}) {
  const {data:classes,error:classError}=await supabase.from(SIMPATIK_TABLES.classes).select('id,nama,tingkat');
  if(classError) throw classError;
  const classId=(classes||[]).find((c:DbRow)=>c.nama===student.className||c.tingkat===student.className)?.id;
  if(!classId) throw new Error('Kelas siswa tidak ditemukan di master Supabase: '+student.className);
  const payload={nama:student.name,nis:student.nis||null,nisn:student.nisn||null,kelas_id:classId,jenis_kelamin:student.gender==='L'?'Laki-laki':'Perempuan',status:student.status,no_hp_wali:student.parentPhone||null,nama_wali:student.parentName||null};
  const query=student.id ? supabase.from(SIMPATIK_TABLES.students).update(payload).eq('id',student.id).select().single() : supabase.from(SIMPATIK_TABLES.students).insert(payload).select().single();
  const {data,error}=await query;
  if(error) throw error;
  return data;
}

export async function deleteSupabaseStudent(id:string) {
  const {error}=await supabase.from(SIMPATIK_TABLES.students).delete().eq('id',id);
  if(error) throw error;
}

export async function saveSupabaseTeacher(teacher: Partial<Teacher> & {id?:string}) {
  const payload={nip:teacher.nip||null,nama_lengkap:teacher.name||'',email:teacher.email||null,peran:teacher.role||'guru',bidang:teacher.subject||null,kelas_diampu:teacher.assignedClass||null,status:teacher.status||'Aktif'};
  const query=teacher.id ? supabase.from(SIMPATIK_TABLES.teachers).update(payload).eq('id',teacher.id).select().single() : supabase.from(SIMPATIK_TABLES.teachers).insert(payload).select().single();
  const {data,error}=await query;
  if(error) throw error;
  return data;
}

export async function saveSupabaseSchoolSetting(values:Record<string,unknown>) {
  const {data,error}=await supabase.from(SIMPATIK_TABLES.schoolSettings).upsert(values).select().single();
  if(error) throw error;
  return data;
}
