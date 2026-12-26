<?php

use Illuminate\Support\Facades\Route;

// Jexk Vector: tracing runs entirely in the visitor's browser
// (public/js/vector-core.js), so Laravel only serves the page.
Route::get('/', fn () => view('home'));
