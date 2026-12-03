@extends('auth.layout')

@section('title', 'Sign up')

@section('form')
@include('auth._tabs', ['active' => 'signup'])

<form class="ax-form @if ($errors->any()) shake @endif" method="POST" action="/signup" id="authForm" novalidate>
    @csrf
    <h1 class="ax-title">Create your account</h1>
    <p class="ax-sub">Request access to the books. It takes a minute.</p>

    <div class="ax-alert info"><i class="fa-solid fa-circle-info"></i><span>For safety, the owner approves every new account. You can sign in once it is activated.</span></div>

    {{-- Bots ke liye jaal: insaan ise nahi bharta --}}
    <div class="ax-hp" aria-hidden="true"><input type="text" name="website" tabindex="-1" autocomplete="off"></div>

    <div class="ax-field">
        <label>Full name <span>*</span></label>
        <div class="ax-input @error('name') bad @enderror">
            <input type="text" name="name" value="{{ old('name') }}" maxlength="80" placeholder="Your full name" autocomplete="name" data-required="Enter your name" autofocus>
            <i class="fa-regular fa-user"></i>
        </div>
        <small class="ax-err" @error('name') data-server @enderror>@error('name') {{ $message }} @enderror</small>
    </div>

    <div class="ax-field">
        <label>Email <span>*</span></label>
        <div class="ax-input @error('email') bad @enderror">
            <input type="email" name="email" value="{{ old('email') }}" maxlength="120" placeholder="you@company.com" autocomplete="username" data-required="Enter your email">
            <i class="fa-regular fa-envelope"></i>
        </div>
        <small class="ax-err" @error('email') data-server @enderror>@error('email') {{ $message }} @enderror</small>
    </div>

    <div class="ax-field">
        <label>Password <span>*</span></label>
        <div class="ax-input @error('password') bad @enderror">
            <input type="password" name="password" maxlength="100" placeholder="8+ characters, letters and numbers" autocomplete="new-password" data-required="Choose a password">
            <i class="fa-solid fa-lock"></i>
        </div>
        <div class="ax-strength" id="axStrength" data-s="0"><i></i><i></i><i></i><i></i><b></b></div>
        <small class="ax-err" @error('password') data-server @enderror>@error('password') {{ $message }} @enderror</small>
    </div>

    <div class="ax-field">
        <label>Confirm password <span>*</span></label>
        <div class="ax-input">
            <input type="password" name="password_confirmation" maxlength="100" placeholder="Type it again" autocomplete="new-password" data-required="Type the password again">
            <i class="fa-solid fa-shield-halved"></i>
        </div>
        <small class="ax-err"></small>
    </div>

    <button type="submit" class="ax-btn" id="authBtn"><span>Request Access</span><i class="fa-solid fa-arrow-right"></i></button>

    <p class="ax-switch">Already have an account? <a href="/login">Sign in</a></p>
    <p class="ax-foot">AccountPro &copy; {{ date('Y') }}</p>
</form>
@endsection