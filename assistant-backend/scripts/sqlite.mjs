import { DatabaseSync } from 'node:sqlite';
export function database(filename=':memory:') {
  const db=new DatabaseSync(filename);db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');
  return {raw:db,prepare(sql){let values=[];const api={bind(...args){values=args;return api;},async first(column){const row=db.prepare(sql).get(...values);return column?(row?.[column]??null):(row??null);},async all(){return {success:true,results:db.prepare(sql).all(...values)};},async run(){const result=db.prepare(sql).run(...values);return{success:true,meta:{changes:Number(result.changes),last_row_id:Number(result.lastInsertRowid)}};}};return api;},async batch(statements){db.exec('BEGIN');try{const results=[];for(const stmt of statements)results.push(await stmt.run());db.exec('COMMIT');return results;}catch(error){db.exec('ROLLBACK');throw error;}}};
}
