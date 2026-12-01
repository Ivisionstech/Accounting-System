<?php

namespace App\Http\Controllers;

use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

class UserController extends Controller
{
    // Aam aur kamzor passwords jo allow nahi
    private const COMMON = [
        '12345678', '123456789', '1234567890', 'password', 'password1', 'password123',
        'qwerty123', 'qwertyuiop', 'abc12345', 'iloveyou1', 'admin123', 'welcome1', 'test12345',
    ];

    // Naya password set karte waqt ke rules (yahan aur AuthController, dono use karte hain)
    public static function newPasswordRules(): array
    {
        return [
            'required',
            'confirmed',
            'different:current_password',
            Password::min(8)->letters()->numbers(),
            function ($attribute, $value, $fail) {
                if (in_array(strtolower((string) $value), self::COMMON, true)) {
                    $fail('This password is too common. Choose a harder one.');
                }
            },
        ];
    }

    public static function passwordMessages(): array
    {
        return [
            'current_password.required' => 'Enter your current password.',
            'current_password.current_password' => 'Your current password is wrong.',
            'password.required' => 'Enter the new password.',
            'password.confirmed' => 'The two new passwords do not match.',
            'password.different' => 'The new password must be different from the current one.',
        ];
    }

    private function rules(?int $ignoreId = null): array
    {
        return [
            'name' => 'required|string|min:2|max:80',
            'email' => 'required|email|max:120|unique:users,email' . ($ignoreId ? ',' . $ignoreId : ''),
            'phone' => ['nullable', 'string', 'max:30', 'regex:/^[0-9+\-\s()]*$/'],
            'job_title' => 'nullable|string|max:80',
            'role' => ['required', Rule::in(array_keys(config('roles.roles')))],
            'active' => 'sometimes|boolean',
            'reset_password' => 'sometimes|boolean',
        ];
    }

    private function messages(): array
    {
        return [
            'name.required' => 'Enter the name.',
            'email.required' => 'Enter the email.',
            'email.email' => 'Enter a valid email address.',
            'email.unique' => 'This email is already used by another user.',
            'phone.regex' => 'Phone can only have numbers, +, - and spaces.',
            'role.required' => 'Choose a role.',
        ];
    }

    // Har user ke liye alag, khud ban jane wala temporary password
    private function tempPassword(): string
    {
        return Str::password(10, true, true, false, false);
    }

    // Aakhri active owner ko hatane ya band karne se rokna
    private function protectOwner(Request $request, User $user, string $newRole, bool $newActive): ?string
    {
        if ($user->id === $request->user()->id && ($newRole !== $user->role || !$newActive)) {
            return 'You cannot change your own role or deactivate yourself.';
        }

        if ($user->isOwner() && ($newRole !== 'owner' || !$newActive)) {
            $others = User::where('role', 'owner')->where('active', true)->where('id', '!=', $user->id)->exists();
            if (!$others) {
                return 'There must be at least one active owner.';
            }
        }

        return null;
    }

    public function index(Request $request)
    {
        $users = User::orderBy('name')->get()->map(function ($u) use ($request) {
            return [
                'id' => $u->id,
                'name' => $u->name,
                'email' => $u->email,
                'phone' => $u->phone ?? '',
                'job_title' => $u->job_title ?? '',
                'role' => $u->role,
                'role_label' => $u->roleLabel(),
                'active' => $u->active,
                'last_login' => $u->last_login_at ? $u->last_login_at->toIso8601String() : null,
                'me' => $u->id === $request->user()->id,
            ];
        });

        $roles = collect(config('roles.roles'))->map(function ($r, $key) {
            return ['key' => $key, 'label' => $r['label'], 'about' => $r['about']];
        })->values();

        return response()->json(['users' => $users, 'roles' => $roles]);
    }

    public function store(Request $request)
    {
        $data = $request->validate($this->rules(), $this->messages());
        unset($data['reset_password']);

        $temp = $this->tempPassword();
        $data['active'] = $data['active'] ?? true;
        $data['password'] = $temp;
        $data['must_change_password'] = true;

        $user = User::create($data);

        return response()->json(['id' => $user->id, 'temp_password' => $temp]);
    }

    public function update(Request $request, User $user)
    {
        $data = $request->validate($this->rules($user->id), $this->messages());
        $reset = !empty($data['reset_password']);
        unset($data['reset_password']);

        $active = array_key_exists('active', $data) ? (bool) $data['active'] : $user->active;

        $problem = $this->protectOwner($request, $user, $data['role'], $active);
        if ($problem) {
            return response()->json(['message' => $problem], 422);
        }

        if ($reset && $user->id === $request->user()->id) {
            return response()->json(['message' => 'For your own account use Change password from the top menu.'], 422);
        }

        $temp = null;
        if ($reset) {
            $temp = $this->tempPassword();
            $data['password'] = $temp;
            $data['must_change_password'] = true;
            AuditLog::record('password_reset', $user, 'Password was reset for ' . $user->name);
        }

        $user->update($data);

        return response()->json(['ok' => true, 'temp_password' => $temp]);
    }

    public function status(Request $request, User $user)
    {
        $data = $request->validate(['active' => 'required|boolean']);

        $problem = $this->protectOwner($request, $user, $user->role, (bool) $data['active']);
        if ($problem) {
            return response()->json(['message' => $problem], 422);
        }

        $user->update(['active' => $data['active']]);

        return response()->json(['ok' => true]);
    }

    // Apna password badalna (navbar ke menu se)
    public function changePassword(Request $request)
    {
        $data = $request->validate([
            'current_password' => 'required|current_password',
            'password' => self::newPasswordRules(),
        ], self::passwordMessages());

        $request->user()->update(['password' => $data['password'], 'must_change_password' => false]);
        AuditLog::record('password_changed', $request->user(), $request->user()->name . ' changed own password');

        return response()->json(['ok' => true]);
    }
}