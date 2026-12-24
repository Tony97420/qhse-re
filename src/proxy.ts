import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

// Vérification rapide : sans cookie de session, on renvoie vers la connexion.
// La vraie vérification des droits est faite côté serveur dans chaque page et action.
export function proxy(request: NextRequest) {
  if (!getSessionCookie(request)) {
    const url = new URL("/connexion", request.url);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next|connexion|hors-connexion|installation|favicon.ico|icon|apple-icon|manifest.webmanifest|sw.js).*)"],
};
