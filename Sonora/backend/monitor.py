"""Audit only route names, numeric IDs and timings. Never persist request bodies or tokens."""
from time import perf_counter
from sqlalchemy import text
from fastapi import Depends, HTTPException
from starlette.concurrency import run_in_threadpool
import logging
import jwt

def register(app, engine, secret, current_user):
    def record(token, method, path, status, ms, error):
        uid = None
        if token:
            try:
                uid = int(jwt.decode(token, secret, algorithms=["HS256"],options={"require":["exp","sub"]})["sub"])
            except (jwt.InvalidTokenError, ValueError, TypeError):
                pass
        with engine.begin() as c:
            c.execute(text("""INSERT INTO events(user_id,method,path,status,elapsed_ms,error)
                VALUES ((SELECT id FROM users WHERE id=:uid),:method,:path,:status,:ms,:error)"""),
                dict(uid=uid,method=method,path=path,status=status,ms=ms,error=error))

    @app.middleware("http")
    async def audit(request,call_next):
        path=request.url.path
        if not path.startswith("/api/") or path=="/api/admin/monitor":
            return await call_next(request)
        start=perf_counter()
        status=500
        error=None
        token=request.cookies.get("sonora")
        try:
            response=await call_next(request)
            status=response.status_code
            if path in ("/api/auth/login","/api/auth/register"):
                token=None
                cookie=response.headers.get("set-cookie","")
                if cookie.startswith("sonora="):
                    token=cookie.split(";",1)[0].split("=",1)[1]
            return response
        except Exception as exc:
            error=type(exc).__name__
            raise
        finally:
            route=getattr(request.scope.get("route"),"path","/api/?")
            for k,v in request.path_params.items():
                if isinstance(v,int):
                    route=route.replace("{"+k+"}",str(v))
            try:
                await run_in_threadpool(record,token,request.method,route,status,
                                        round(1000*(perf_counter()-start)),error)
            except Exception:
                logging.getLogger("uvicorn.error").warning("Sonora: event storage unavailable")

    @app.get("/api/admin/monitor")
    def monitor(offset:int=0, errors:bool=False, user_id:int|None=None, user=Depends(current_user)):
        if user["role"]!="admin":
            raise HTTPException(403,"Требуются права администратора")
        with engine.connect() as c:
            users=c.execute(text("""SELECT u.id,u.name,u.role,u.email,u.blocked,
                (SELECT count(*) FROM sessions WHERE user_id=u.id AND expires>now()) AS sessions,
                EXISTS(SELECT 1 FROM sessions WHERE user_id=u.id AND expires>now() AND last_seen > now()-interval '2 minutes') AS online,
                (SELECT max(created_at) FROM events WHERE user_id=u.id) AS last_seen,
                (SELECT min(created_at) FROM events WHERE user_id=u.id AND path='/api/auth/register' AND status<300) AS joined,
                (SELECT count(*) FROM likes WHERE user_id=u.id) AS likes,
                (SELECT count(*) FROM playlists WHERE user_id=u.id) AS lists,
                (SELECT count(*) FROM history WHERE user_id=u.id) AS plays
                FROM users u ORDER BY last_seen DESC NULLS LAST""")).mappings().all()
            events=c.execute(text("""SELECT * FROM events WHERE (NOT :errors OR status>=400)
                AND (:uid=0 OR user_id=:uid) ORDER BY id DESC LIMIT 101 OFFSET :offset"""),
                dict(errors=errors,uid=user_id or 0,offset=max(0,offset))).mappings().all()
            from backend.atmosphere import week_data
            totals=week_data(c,None)
            analytics=dict(online=sum(u["online"] for u in users), days=totals["days"],seconds=totals["seconds"],plays=totals["plays"])
            return dict(analytics=analytics,users=[dict(u) for u in users],events=[dict(e) for e in events[:100]],more=len(events)>100)
