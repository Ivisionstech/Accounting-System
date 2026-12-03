<?php

namespace App\Http\Controllers;

use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rules\Password;

class AuthController extends Controller
{
    public function showLogin()
    {
        // Software pehli baar khula hai to pehle owner ka account banao
        if (User::count() === 0) {
            return redirect('/setup');
        }

        return view('auth.login');
    }

    public function login(Request $request)
    {
        $cred = $request->validate([
            'email' => 'required|email',
            'password' => 'required',
        ], [
            'email.required' => 'Enter your email.',
            'email.email' => 'Enter a valid email address.',
            'password.required' => 'Enter your password.',
        ]);

        // Sign up wala account jo abhi owner ne activate nahi kiya: saaf batao (sirf sahi password par)
        $waiting = User::where('email', $cred['email'])->first();
        if ($waiting && !$waiting->active && Hash::check($cred['password'], $waiting->password)) {
            return back()
                ->withErrors(['email' => 'Your account is waiting for the owner to approve it. Please try again later.'])
                ->onlyInput('email');
        }

        $ok = Auth::attempt([
            'email' => $cred['email'],
            'password' => $cred['password'],
            'active' => true,
        ], $request->boolean('remember'));

        if (!$ok) {
            return back()
                ->withErrors(['email' => 'Wrong email or password, or this account is inactive.'])
                ->onlyInput('email');
        }

        $request->session()->regenerate();

        $user = $request->user();
        $user->forceFill(['last_login_at' => now()])->saveQuietly();
        AuditLog::record('login', $user, $user->name . ' logged in');

        return redirect()->intended('/');
    }

    public function logout(Request $request)
    {
        if ($request->user()) {
            AuditLog::record('logout', $request->user(), $request->user()->name . ' logged out');
        }

        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect('/login');
    }

    public function showSignup()
    {
        if (!config('signup.enabled')) {
            return redirect('/login');
        }

        if (User::count() === 0) {
            return redirect('/setup');
        }

        return view('auth.signup');
    }

    // Naya account "inactive" banta hai. Owner Users page se role de kar activate karta hai.
    public function signup(Request $request)
    {
        if (!config('signup.enabled')) {
            return redirect('/login');
        }

        // Bots ka jaal bhara hua ho to chup chap wapas bhej do
        if ($request->filled('website')) {
            return redirect('/login');
        }

        $data = $request->validate([
            'name' => 'required|string|min:2|max:80',
            'email' => 'required|email|max:120|unique:users,email',
            'password' => ['required', 'confirmed', Password::min(8)->letters()->numbers()],
        ], [
            'name.required' => 'Enter your name.',
            'email.required' => 'Enter your email.',
            'email.email' => 'Enter a valid email address.',
            'email.unique' => 'This email is already used.',
            'password.required' => 'Choose a password.',
            'password.confirmed' => 'The two passwords do not match.',
        ]);

        User::create([
            'name' => $data['name'],
            'email' => $data['email'],
            'password' => $data['password'],
            'role' => 'staff',
            'active' => false,
            'must_change_password' => false,
            'job_title' => 'Sign-up request',
        ]);

        return redirect('/login')->with('status', 'Request sent! The owner will activate your account, then you can sign in.');
    }

    public function showSetup()
    {
        if (User::count() > 0) {
            return redirect('/login');
        }

        return view('auth.setup');
    }

    public function setup(Request $request)
    {
        if (User::count() > 0) {
            return redirect('/login');
        }

        $data = $request->validate([
            'name' => 'required|string|min:2|max:80',
            'email' => 'required|email|max:120|unique:users,email',
            'password' => ['required', 'confirmed', Password::min(8)->letters()->numbers()],
        ], [
            'name.required' => 'Enter your name.',
            'email.required' => 'Enter your email.',
            'email.email' => 'Enter a valid email address.',
            'email.unique' => 'This email is already used.',
            'password.required' => 'Choose a password.',
            'password.confirmed' => 'The two passwords do not match.',
        ]);

        $user = User::create([
            'name' => $data['name'],
            'email' => $data['email'],
            'password' => $data['password'],
            'role' => 'owner',
            'active' => true,
        ]);

        Auth::login($user);
        $request->session()->regenerate();

        return redirect('/');
    }
    
    public function showForcePassword(Request $request)
    {
        if (!$request->user()->must_change_password) {
            return redirect('/');
        }

        return view('auth.change-password');
    }

    public function forcePassword(Request $request)
    {
        $data = $request->validate([
            'current_password' => 'required|current_password',
            'password' => UserController::newPasswordRules(),
        ], UserController::passwordMessages());

        $request->user()->update(['password' => $data['password'], 'must_change_password' => false]);
        AuditLog::record('password_changed', $request->user(), $request->user()->name . ' set a new password');

        return redirect('/');
    }
}