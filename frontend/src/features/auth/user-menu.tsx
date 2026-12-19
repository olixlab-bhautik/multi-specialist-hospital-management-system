import { logout } from "./actions";
import { getCurrentUser } from "./current-user";

export async function UserMenu() {
  const user = await getCurrentUser();

  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="text-slate-600">
        {user.fullName} <span className="text-slate-400">({user.email})</span>
      </span>
      <form action={logout}>
        <button
          type="submit"
          className="rounded-md border border-slate-300 px-3 py-1 hover:bg-slate-100"
        >
          Log out
        </button>
      </form>
    </div>
  );
}
