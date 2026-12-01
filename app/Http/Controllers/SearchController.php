<?php

namespace App\Http\Controllers;

use App\Models\Customer;
use App\Models\Expense;
use App\Models\Invoice;
use App\Models\Product;
use App\Models\Purchase;
use App\Models\Vendor;
use Illuminate\Http\Request;

// Upar wale search box ke liye: har module mein se thore thore natije, sirf wahi jin ka user ko access hai
class SearchController extends Controller
{
    public function search(Request $request)
    {
        $q = trim((string) $request->query('q', ''));

        if (mb_strlen($q) < 2) {
            return response()->json(['groups' => []]);
        }

        $q = mb_substr($q, 0, 60);
        $like = '%' . $q . '%';
        $user = $request->user();
        $groups = [];

        if ($user->hasPermission('sales')) {
            $groups[] = $this->group('customers', 'Customers', 'fa-solid fa-user', '/customers',
                Customer::where(function ($w) use ($like) {
                    $w->where('name', 'like', $like)->orWhere('phone', 'like', $like)->orWhere('city', 'like', $like);
                })->orderBy('name')->limit(5)->get()->map(function ($c) {
                    return ['title' => $c->name, 'sub' => trim($c->phone . ($c->city ? ' - ' . $c->city : '')), 'term' => $c->name];
                })
            );

            $groups[] = $this->group('invoices', 'Invoices', 'fa-solid fa-file-invoice', '/invoices',
                Invoice::with('customer')->where(function ($w) use ($like) {
                    $w->where('no', 'like', $like)->orWhereHas('customer', function ($c) use ($like) {
                        $c->where('name', 'like', $like);
                    });
                })->orderByDesc('date')->limit(5)->get()->map(function ($i) {
                    return ['title' => $i->no, 'sub' => trim(($i->customer->name ?? '') . ' - ' . $i->date, ' -'), 'term' => $i->no];
                })
            );
        }

        if ($user->hasPermission('purchases')) {
            $groups[] = $this->group('vendors', 'Vendors', 'fa-solid fa-truck', '/vendors',
                Vendor::where(function ($w) use ($like) {
                    $w->where('name', 'like', $like)->orWhere('company', 'like', $like)->orWhere('phone', 'like', $like);
                })->orderBy('name')->limit(5)->get()->map(function ($v) {
                    return ['title' => $v->name, 'sub' => trim(($v->company ?: '') . ($v->company && $v->phone ? ' - ' : '') . ($v->phone ?: '')), 'term' => $v->name];
                })
            );

            $groups[] = $this->group('purchases', 'Purchases', 'fa-solid fa-cart-shopping', '/purchases',
                Purchase::with('vendor')->where(function ($w) use ($like) {
                    $w->where('no', 'like', $like)->orWhereHas('vendor', function ($v) use ($like) {
                        $v->where('name', 'like', $like);
                    });
                })->orderByDesc('date')->limit(5)->get()->map(function ($p) {
                    return ['title' => $p->no, 'sub' => trim(($p->vendor->name ?? '') . ' - ' . $p->date, ' -'), 'term' => $p->no];
                })
            );
        }

        if ($user->hasPermission('inventory')) {
            $groups[] = $this->group('products', 'Products', 'fa-solid fa-boxes-stacked', '/inventory',
                Product::where(function ($w) use ($like) {
                    $w->where('name', 'like', $like)->orWhere('sku', 'like', $like)->orWhere('category', 'like', $like);
                })->orderBy('name')->limit(5)->get()->map(function ($p) {
                    return ['title' => $p->name, 'sub' => trim(($p->sku ?: '') . ($p->sku && $p->category ? ' - ' : '') . ($p->category ?: '')), 'term' => $p->name];
                })
            );
        }

        if ($user->hasPermission('expenses')) {
            $groups[] = $this->group('expenses', 'Expenses', 'fa-solid fa-receipt', '/expenses',
                Expense::where(function ($w) use ($like) {
                    $w->where('title', 'like', $like)->orWhere('category', 'like', $like)->orWhere('note', 'like', $like);
                })->orderByDesc('date')->limit(5)->get()->map(function ($e) {
                    return ['title' => $e->title, 'sub' => trim(($e->category ?: '') . ' - ' . $e->date, ' -'), 'term' => $e->title];
                })
            );
        }

        return response()->json([
            'groups' => array_values(array_filter($groups, function ($g) {
                return count($g['items']) > 0;
            })),
        ]);
    }

    // Har natije ka link: us page par, wahi lafz search box mein bhara hua
    private function group(string $key, string $label, string $icon, string $page, $items): array
    {
        return [
            'key' => $key,
            'label' => $label,
            'icon' => $icon,
            'items' => $items->map(function ($i) use ($page) {
                return [
                    'title' => (string) $i['title'],
                    'sub' => (string) $i['sub'],
                    'url' => $page . '?search=' . rawurlencode((string) $i['term']),
                ];
            })->values()->all(),
        ];
    }
}