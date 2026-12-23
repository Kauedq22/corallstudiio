import getpass
import re

from sqlalchemy import select

from app.database import SessionLocal
from app.models import User
from app.security import hash_password


def main() -> None:
    username = input("Usuário administrador: ").strip()
    email = input("E-mail: ").strip()
    password = getpass.getpass("Senha (mínimo de 12 caracteres): ")
    confirmation = getpass.getpass("Confirme a senha: ")

    if not re.fullmatch(r"[A-Za-z0-9_.-]{3,80}", username):
        raise SystemExit("O usuário deve ter 3 a 80 caracteres válidos.")
    if len(password) < 12:
        raise SystemExit("A senha deve ter pelo menos 12 caracteres.")
    if password != confirmation:
        raise SystemExit("As senhas não conferem.")

    with SessionLocal() as db:
        exists = db.scalar(
            select(User.id).where((User.username == username) | (User.email == email))
        )
        if exists is not None:
            raise SystemExit("Já existe uma conta com esse usuário ou e-mail.")
        db.add(
            User(
                username=username,
                email=email,
                password_hash=hash_password(password),
                role="admin",
            )
        )
        db.commit()
    print("Administrador criado.")


if __name__ == "__main__":
    main()
