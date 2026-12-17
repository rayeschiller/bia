/**
 * Auth.js v5: Google sign-in, JWT sessions in an httpOnly cookie, no database.
 * Env (read by Auth.js at request time): AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET,
 * AUTH_SECRET; optional AUTH_URL. trustHost is on: Vercel sets the Host header.
 */
import NextAuth from "next-auth";
import Google from "next-auth/providers/google";

declare module "next-auth" {
  interface Session {
    googleEmailVerified?: boolean;
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [Google],
  session: { strategy: "jwt" },
  trustHost: true,
  callbacks: {
    jwt({ token, account, profile }) {
      // Without an adapter Auth.js gives the user a random id; key data by Google's
      // stable account id ("sub") instead so it's the same on every device.
      if (account?.provider === "google" && account.providerAccountId) {
        token.sub = account.providerAccountId;
        token.googleEmailVerified = profile?.email_verified === true && !!profile.email
          && profile.email.toLowerCase() === token.email?.toLowerCase();
      }
      return token;
    },
    session({ session, token }) {
      if (token.sub) session.user.id = token.sub;
      session.googleEmailVerified = token.googleEmailVerified === true;
      return session;
    },
  },
});

export type GoogleAccount = { sub: string; email: string | null; verified: boolean };

/** Only use identity from the signed Google session for access decisions. */
export async function currentAccount(): Promise<GoogleAccount | null> {
  try {
    const session = await auth();
    if (!session?.user?.id) return null;
    return { sub: session.user.id, email: session.user.email ?? null, verified: session.googleEmailVerified === true };
  } catch {
    return null;
  }
}

export async function currentUserId(): Promise<string | null> {
  return (await currentAccount())?.sub ?? null;
}
