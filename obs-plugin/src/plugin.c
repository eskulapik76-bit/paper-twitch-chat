#include <sys/stat.h>
#include <time.h>
#include <obs-module.h>
#include <graphics/vec2.h>
#include <graphics/vec4.h>
#include <util/bmem.h>
#include <util/platform.h>
#include <windows.h>
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>

OBS_DECLARE_MODULE()
MODULE_EXPORT const char *obs_module_description(void)
{
	return "Rounded liquid glass regions over a background scene; separate browser text stays sharp.";
}

#define MAX_RECTS 16
#define POLL_SECONDS 0.1

struct glass_settings {
	float x, y, width, height;
	float radius, refraction, blur, tint, highlight;
};

struct glass_filter {
	obs_source_t *source;
	gs_effect_t *effect;
	gs_eparam_t *rects_param, *count_param, *size_param, *radius_param;
	gs_eparam_t *refraction_param, *blur_param, *tint_param, *highlight_param;
	gs_eparam_t *text_mask_param, *overlay_bounds_param, *has_text_mask_param;
	gs_texrender_t *text_render;
	char *text_source;
	obs_source_t *held_text_source;
	bool rendering_text;
	CRITICAL_SECTION lock;
	char *layout_path;
	struct glass_settings settings;
	struct vec4 rects[MAX_RECTS];
	int count;
	double elapsed;
};

static const char *glass_name(void *unused)
{
	UNUSED_PARAMETER(unused);
	return "Жидкое стекло чата (фон)";
}

static float setting_number(obs_data_t *data, const char *name, float low, float high)
{
	double value = obs_data_get_double(data, name);
	if (!isfinite(value))
		return low;
	return (float)fmin(fmax(value, low), high);
}

static void glass_update(void *data, obs_data_t *settings)
{
	struct glass_filter *filter = data;
	char *path = bstrdup(obs_data_get_string(settings, "layout_path"));
	char *text_source = bstrdup(obs_data_get_string(settings, "text_source"));
	EnterCriticalSection(&filter->lock);
	bfree(filter->layout_path);
	filter->layout_path = path;
	bfree(filter->text_source);
	filter->text_source = text_source;
	filter->settings.x = setting_number(settings, "overlay_x", -32768.0f, 32768.0f);
	filter->settings.y = setting_number(settings, "overlay_y", -32768.0f, 32768.0f);
	filter->settings.width = setting_number(settings, "overlay_width", 1.0f, 32768.0f);
	filter->settings.height = setting_number(settings, "overlay_height", 1.0f, 32768.0f);
	filter->settings.radius = setting_number(settings, "radius", 0.0f, 512.0f);
	filter->settings.refraction = setting_number(settings, "refraction", 0.0f, 100.0f);
	filter->settings.blur = setting_number(settings, "blur", 0.0f, 64.0f);
	filter->settings.tint = setting_number(settings, "tint", 0.0f, 1.0f);
	filter->settings.highlight = setting_number(settings, "highlight", 0.0f, 1.0f);
	filter->count = 0;
	memset(filter->rects, 0, sizeof(filter->rects));
	LeaveCriticalSection(&filter->lock);
}

/* Invalid/partially written files clear the rectangles. No file contents or paths are logged. */
static void read_layout(struct glass_filter *filter)
{
	struct vec4 parsed[MAX_RECTS] = {0};
	int count = 0;
	double version = 0.0, declared = 0.0;
	double viewport_width = 0.0, viewport_height = 0.0;
	FILE *file = NULL;
	if (filter->layout_path && *filter->layout_path)
		file = os_fopen(filter->layout_path, "rb");
	if (!file)
		goto done;
	struct stat file_info;
	if (os_stat(filter->layout_path, &file_info) != 0 || difftime(time(NULL), file_info.st_mtime) > 3.0)
		goto done;
	if (fscanf(file, "%lf %lf %lf %lf", &version, &viewport_width,
		   &viewport_height, &declared) != 4 ||
	    version != 1.0 || !isfinite(viewport_width) || !isfinite(viewport_height) ||
	    viewport_width <= 0.0 || viewport_height <= 0.0 ||
	    viewport_width > 1000000.0 || viewport_height > 1000000.0 ||
	    !isfinite(declared) || declared < 0.0 || floor(declared) != declared)
		goto done;
	count = declared > MAX_RECTS ? MAX_RECTS : (int)declared;
	for (int i = 0; i < count; ++i) {
		double x, y, w, h;
		if (fscanf(file, "%lf %lf %lf %lf", &x, &y, &w, &h) != 4 ||
		    !isfinite(x) || !isfinite(y) || !isfinite(w) || !isfinite(h) ||
		    x < 0.0 || y < 0.0 || x > 1.0 || y > 1.0 ||
		    w <= 0.0 || h <= 0.0 || w > 1.0 || h > 1.0 ||
		    x + w > 1.000001 || y + h > 1.000001) {
			count = 0;
			goto done;
		}
		vec4_set(&parsed[i], (float)x, (float)y, (float)w, (float)h);
	}

done:
	if (file)
		fclose(file);
	filter->count = count;
	memcpy(filter->rects, parsed, sizeof(parsed));
}

static void glass_tick(void *data, float seconds)
{
	struct glass_filter *filter = data;
	if (!isfinite(seconds) || seconds <= 0.0f)
		return;
	EnterCriticalSection(&filter->lock);
	filter->elapsed += (double)seconds;
	if (filter->elapsed >= POLL_SECONDS) {
		filter->elapsed = 0.0;
		read_layout(filter);
		obs_source_t *mask = obs_get_source_by_name(filter->text_source ? filter->text_source : "");
		if (mask == filter->source || mask == obs_filter_get_parent(filter->source)) {
			obs_source_release(mask);
			mask = NULL;
		}
		if (mask != filter->held_text_source) {
			if (filter->held_text_source) {
				obs_source_dec_showing(filter->held_text_source);
				obs_source_release(filter->held_text_source);
			}
			filter->held_text_source = mask;
			if (mask) obs_source_inc_showing(mask);
		} else {
			obs_source_release(mask);
		}
	}
	LeaveCriticalSection(&filter->lock);
}

static gs_texture_t *render_text_mask(struct glass_filter *filter, obs_source_t *target,
				     const char *name)
{
	if (!filter->text_render || !name || !*name)
		return NULL;
	obs_source_t *source = obs_get_source_by_name(name);
	if (!source)
		return NULL;
	gs_texture_t *texture = NULL;
	if (source == filter->source || source == target ||
	    source == obs_filter_get_parent(filter->source))
		goto done;
	uint32_t width = obs_source_get_width(source);
	uint32_t height = obs_source_get_height(source);
	if (!width || !height)
		goto done;
	gs_texrender_reset(filter->text_render);
	if (gs_texrender_begin(filter->text_render, width, height)) {
		struct vec4 clear;
		vec4_zero(&clear);
		gs_blend_state_push();
		gs_projection_push();
		gs_clear(GS_CLEAR_COLOR, &clear, 0.0f, 0);
		gs_ortho(0.0f, (float)width, 0.0f, (float)height, -100.0f, 100.0f);
		gs_blend_function(GS_BLEND_ONE, GS_BLEND_INVSRCALPHA);
		filter->rendering_text = true;
		obs_source_video_render(source);
		filter->rendering_text = false;
		gs_projection_pop();
		gs_blend_state_pop();
		gs_texrender_end(filter->text_render);
		texture = gs_texrender_get_texture(filter->text_render);
	}

done:
	obs_source_release(source);
	return texture;
}

static void glass_render(void *data, gs_effect_t *unused)
{
	UNUSED_PARAMETER(unused);
	struct glass_filter *filter = data;
	if (filter->rendering_text) {
		obs_source_skip_video_filter(filter->source);
		return;
	}
	obs_source_t *target = obs_filter_get_target(filter->source);
	uint32_t width = target ? obs_source_get_base_width(target) : 0;
	uint32_t height = target ? obs_source_get_base_height(target) : 0;
	struct vec4 rects[MAX_RECTS];
	struct glass_settings settings;
	int count;
	EnterCriticalSection(&filter->lock);
	settings = filter->settings;
	count = filter->count;
	memcpy(rects, filter->rects, sizeof(rects));
	LeaveCriticalSection(&filter->lock);
	if (!filter->effect || !width || !height || count == 0) {
		obs_source_skip_video_filter(filter->source);
		return;
	}
	for (int i = 0; i < count; ++i) {
		rects[i].x = (settings.x + rects[i].x * settings.width) / (float)width;
		rects[i].y = (settings.y + rects[i].y * settings.height) / (float)height;
		rects[i].z = rects[i].z * settings.width / (float)width;
		rects[i].w = rects[i].w * settings.height / (float)height;
	}
	EnterCriticalSection(&filter->lock);
	char *text_source = filter->text_source ? bstrdup(filter->text_source) : NULL;
	LeaveCriticalSection(&filter->lock);
	gs_texture_t *text_mask = render_text_mask(filter, target, text_source);
	bfree(text_source);
	if (!obs_source_process_filter_begin(filter->source, GS_RGBA, OBS_NO_DIRECT_RENDERING))
		return;
	struct vec4 overlay_bounds;
	vec4_set(&overlay_bounds, settings.x / (float)width, settings.y / (float)height,
		 settings.width / (float)width, settings.height / (float)height);
	gs_effect_set_texture(filter->text_mask_param, text_mask);
	gs_effect_set_vec4(filter->overlay_bounds_param, &overlay_bounds);
	gs_effect_set_bool(filter->has_text_mask_param, text_mask != NULL);
	struct vec2 image_size;
	vec2_set(&image_size, (float)width, (float)height);
	gs_effect_set_val(filter->rects_param, rects, sizeof(rects));
	gs_effect_set_int(filter->count_param, count);
	gs_effect_set_vec2(filter->size_param, &image_size);
	gs_effect_set_float(filter->radius_param, settings.radius);
	gs_effect_set_float(filter->refraction_param, settings.refraction);
	gs_effect_set_float(filter->blur_param, settings.blur);
	gs_effect_set_float(filter->tint_param, settings.tint);
	gs_effect_set_float(filter->highlight_param, settings.highlight);
	obs_source_process_filter_end(filter->source, filter->effect, width, height);
}

static void glass_destroy(void *data)
{
	struct glass_filter *filter = data;
	if (!filter)
		return;
	obs_enter_graphics();
	if (filter->effect)
		gs_effect_destroy(filter->effect);
	if (filter->text_render)
		gs_texrender_destroy(filter->text_render);
	obs_leave_graphics();
	bfree(filter->layout_path);
	bfree(filter->text_source);
	if (filter->held_text_source) {
		obs_source_dec_showing(filter->held_text_source);
		obs_source_release(filter->held_text_source);
	}
	DeleteCriticalSection(&filter->lock);
	bfree(filter);
}

static void *glass_create(obs_data_t *settings, obs_source_t *source)
{
	struct glass_filter *filter = bzalloc(sizeof(*filter));
	filter->source = source;
	InitializeCriticalSection(&filter->lock);
	char *path = obs_module_file("liquid-glass.effect");
	char *errors = NULL;
	obs_enter_graphics();
	if (path)
		filter->effect = gs_effect_create_from_file(path, &errors);
	filter->text_render = gs_texrender_create(GS_RGBA, GS_ZS_NONE);
	obs_leave_graphics();
	bfree(path);
	if (!filter->effect) {
		blog(LOG_ERROR, "[liquid-chat-glass] Could not load the effect: %s", errors ? errors : "missing effect file");
		bfree(errors);
		glass_destroy(filter);
		return NULL;
	}
	bfree(errors);
	filter->rects_param = gs_effect_get_param_by_name(filter->effect, "rects");
	filter->count_param = gs_effect_get_param_by_name(filter->effect, "rect_count");
	filter->size_param = gs_effect_get_param_by_name(filter->effect, "image_size");
	filter->radius_param = gs_effect_get_param_by_name(filter->effect, "radius_px");
	filter->refraction_param = gs_effect_get_param_by_name(filter->effect, "refraction_px");
	filter->blur_param = gs_effect_get_param_by_name(filter->effect, "blur_px");
	filter->tint_param = gs_effect_get_param_by_name(filter->effect, "tint_strength");
	filter->highlight_param = gs_effect_get_param_by_name(filter->effect, "edge_highlight");
	filter->text_mask_param = gs_effect_get_param_by_name(filter->effect, "text_mask");
	filter->overlay_bounds_param = gs_effect_get_param_by_name(filter->effect, "overlay_bounds");
	filter->has_text_mask_param = gs_effect_get_param_by_name(filter->effect, "has_text_mask");
	if (!filter->rects_param || !filter->count_param || !filter->size_param ||
	    !filter->radius_param || !filter->refraction_param || !filter->blur_param ||
	    !filter->tint_param || !filter->highlight_param || !filter->text_mask_param ||
	    !filter->overlay_bounds_param || !filter->has_text_mask_param || !filter->text_render) {
		blog(LOG_ERROR, "[liquid-chat-glass] Missing required effect parameters.");
		glass_destroy(filter);
		return NULL;
	}
	glass_update(filter, settings);
	return filter;
}

static void glass_defaults(obs_data_t *settings)
{
	obs_data_set_default_string(settings, "layout_path", "");
	obs_data_set_default_string(settings, "text_source", "Liquid Glass - text mask");
	obs_data_set_default_double(settings, "overlay_x", 0.0);
	obs_data_set_default_double(settings, "overlay_y", 0.0);
	obs_data_set_default_double(settings, "overlay_width", 500.0);
	obs_data_set_default_double(settings, "overlay_height", 700.0);
	obs_data_set_default_double(settings, "radius", 28.0);
	obs_data_set_default_double(settings, "refraction", 12.0);
	obs_data_set_default_double(settings, "blur", 5.0);
	obs_data_set_default_double(settings, "tint", 0.16);
	obs_data_set_default_double(settings, "highlight", 0.35);
}

static obs_properties_t *glass_properties(void *unused)
{
	UNUSED_PARAMETER(unused);
	obs_properties_t *props = obs_properties_create();
	obs_properties_add_text(props, "text_source", "Источник маски текста (имя)", OBS_TEXT_DEFAULT);
	obs_properties_add_path(props, "layout_path", "Файл раскладки layout.txt", OBS_PATH_FILE,
				"Текстовые файлы (*.txt);;Все файлы (*.*)", NULL);
	obs_properties_add_float(props, "overlay_x", "Позиция оверлея X (пикс.)", -32768, 32768, 1);
	obs_properties_add_float(props, "overlay_y", "Позиция оверлея Y (пикс.)", -32768, 32768, 1);
	obs_properties_add_float(props, "overlay_width", "Ширина оверлея (пикс.)", 1, 32768, 1);
	obs_properties_add_float(props, "overlay_height", "Высота оверлея (пикс.)", 1, 32768, 1);
	obs_properties_add_float_slider(props, "radius", "Радиус углов (пикс.)", 0, 512, 1);
	obs_properties_add_float_slider(props, "refraction", "Преломление (пикс.)", 0, 100, 0.5);
	obs_properties_add_float_slider(props, "blur", "Радиус размытия (пикс.)", 0, 64, 0.5);
	obs_properties_add_float_slider(props, "tint", "Тонировка", 0, 1, 0.01);
	obs_properties_add_float_slider(props, "highlight", "Подсветка края", 0, 1, 0.01);
	return props;
}

static struct obs_source_info glass_info = {
	.id = "liquid-chat-glass",
	.type = OBS_SOURCE_TYPE_FILTER,
	.output_flags = OBS_SOURCE_VIDEO,
	.get_name = glass_name,
	.create = glass_create,
	.destroy = glass_destroy,
	.update = glass_update,
	.get_defaults = glass_defaults,
	.get_properties = glass_properties,
	.video_tick = glass_tick,
	.video_render = glass_render,
};

bool obs_module_load(void)
{
	obs_register_source(&glass_info);
	return true;
}
