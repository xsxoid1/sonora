SELECT id,name,email,role FROM users ORDER BY id;
SELECT id,created_at,user_id,method,path,status,elapsed_ms,error FROM events ORDER BY id DESC LIMIT 100;
SELECT u.name,t.title,h.played_at FROM history h JOIN users u ON h.user_id=u.id JOIN tracks t ON h.track_id=t.id ORDER BY h.played_at DESC;
SELECT p.title,u.name,count(pt.track_id) AS tracks FROM playlists p JOIN users u ON p.user_id=u.id LEFT JOIN playlist_tracks pt ON p.id=pt.playlist_id GROUP BY p.id,u.name;
